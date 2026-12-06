function reply(res,status,data){res.status(status).json(data)}
export default async function handler(req,res){
  if(req.method!=='GET')return reply(res,405,{error:'GET only'})
  const base=process.env.VITE_SUPABASE_URL
  const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!base||!key)return reply(res,503,{error:'Menu service is not configured'})
  try{
    const headers={apikey:key,Authorization:'Bearer '+key}
    const vr=new URL('/rest/v1/vendors',base);vr.searchParams.set('select','id,business_name');vr.searchParams.set('status','eq.approved')
    const vres=await fetch(vr,{headers});if(!vres.ok)throw new Error('Restaurant list unavailable')
    const vendors=await vres.json();const ids=vendors.map(v=>v.id)
    if(!ids.length)return reply(res,200,{items:[]})
    const mr=new URL('/rest/v1/menu_items',base);mr.searchParams.set('select','id,vendor_id,name,price,image_url,available');mr.searchParams.set('available','eq.true');mr.searchParams.set('vendor_id','in.('+ids.join(',')+')');mr.searchParams.set('limit','40')
    const mres=await fetch(mr,{headers});if(!mres.ok)throw new Error('Menu unavailable')
    const menu=await mres.json();const names=new Map(vendors.map(v=>[v.id,v.business_name]))
    return reply(res,200,{items:menu.map(x=>({id:x.id,name:x.name,price:Number(x.price),image_url:x.image_url||null,restaurant:names.get(x.vendor_id)||'Restaurant'}))})
  }catch(e){console.error('Menu API:',e.message);return reply(res,500,{error:'Menu could not be loaded'})}
}