function reply(res,status,data){res.status(status).json(data)}
function restaurantSlug(req){
  const query=req.query?.restaurant
  if(typeof query==='string')return query
  return new URL(req.url,'https://milki.example').searchParams.get('restaurant')||'milki-ai-smart-restaurant'
}
export default async function handler(req,res){
  if(req.method!=='GET')return reply(res,405,{error:'GET only'})
  const base=process.env.VITE_SUPABASE_URL
  const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!base||!key)return reply(res,503,{error:'Menu service is not configured'})
  const slug=restaurantSlug(req)
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return reply(res,400,{error:'Invalid restaurant link'})
  try{
    const headers={apikey:key,Authorization:'Bearer '+key}
    const settingsUrl=new URL('/rest/v1/restaurant_settings',base)
    settingsUrl.searchParams.set('select','id,restaurant_name,slogan,currency,slug,business_type')
    settingsUrl.searchParams.set('slug','eq.'+slug)
    settingsUrl.searchParams.set('limit','1')
    const settingsRes=await fetch(settingsUrl,{headers})
    if(!settingsRes.ok)throw new Error('Restaurant settings unavailable')
    const settings=(await settingsRes.json())[0]
    if(!settings)return reply(res,404,{error:'Restaurant not found'})
    const menuUrl=new URL('/rest/v1/menu_items',base)
    menuUrl.searchParams.set('select','id,restaurant_id,category_id,name_en,name_om,name_am,description_en,description_om,description_am,price,image_url,is_available')
    menuUrl.searchParams.set('restaurant_id','eq.'+settings.id)
    menuUrl.searchParams.set('is_available','eq.true')
    menuUrl.searchParams.set('order','name_en.asc')
    menuUrl.searchParams.set('limit','100')
    const menuRes=await fetch(menuUrl,{headers})
    if(!menuRes.ok)throw new Error('Restaurant menu unavailable')
    const items=await menuRes.json()
    return reply(res,200,{restaurant:settings,items:items.map(x=>({...x,price:Number(x.price)}))})
  }catch(e){console.error('Menu API:',e.message);return reply(res,500,{error:'Menu could not be loaded'})}
}
