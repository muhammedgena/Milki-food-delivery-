function reply(res,status,data){res.status(status).json(data)}
export default async function handler(req,res){
  if(req.method!=='POST')return reply(res,405,{error:'POST only'})
  const base=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!base||!key)return reply(res,503,{error:'Order service is not configured'})
  const {items,customer_name,table_id,notes,restaurant='milki-ai-smart-restaurant'}=req.body||{}
  if(typeof restaurant!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(restaurant))return reply(res,400,{error:'Invalid restaurant link'})
  if(!Array.isArray(items)||items.length<1||items.length>20)return reply(res,400,{error:'Please choose menu items first.'})
  const clean=items.map(x=>({menu_item_id:String(x.menu_item_id||''),quantity:Number(x.quantity)}))
  if(clean.some(x=>!/^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(x.menu_item_id)||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>20))return reply(res,400,{error:'Invalid menu selection.'})
  if(customer_name!=null&&(typeof customer_name!=='string'||customer_name.length>100))return reply(res,400,{error:'Customer name is too long.'})
  if(notes!=null&&(typeof notes!=='string'||notes.length>500))return reply(res,400,{error:'Order notes are too long.'})
  try{
    const settingsUrl=new URL('/rest/v1/restaurant_settings',base)
    settingsUrl.searchParams.set('select','id')
    settingsUrl.searchParams.set('slug','eq.'+restaurant)
    settingsUrl.searchParams.set('limit','1')
    const settingsRes=await fetch(settingsUrl,{headers:{apikey:key,Authorization:'Bearer '+key}})
    if(!settingsRes.ok)throw new Error('Could not identify restaurant')
    const settings=(await settingsRes.json())[0]
    if(!settings)return reply(res,404,{error:'Restaurant not found'})
    const r=await fetch(new URL('/rest/v1/rpc/place_restaurant_order',base),{
      method:'POST',
      headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({p_restaurant_id:settings.id,p_items:clean,p_customer_name:customer_name||null,p_table_id:table_id||null,p_notes:notes||null})
    })
    const data=await r.json()
    if(!r.ok){console.error('Order RPC:',r.status,data);return reply(res,400,{error:'Your order could not be confirmed. Please check the menu and try again.'})}
    const order=Array.isArray(data)?data[0]:data
    return reply(res,200,{success:true,order_id:order.order_id,order_number:order.order_number,total_amount:Number(order.total_amount),payment_method:'pay_at_restaurant',payment_status:'unpaid'})
  }catch(e){console.error('Order API:',e.message);return reply(res,500,{error:'Order service is temporarily unavailable.'})}
}