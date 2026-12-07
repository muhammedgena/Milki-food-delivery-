function reply(res,status,data){res.status(status).json(data)}
export default async function handler(req,res){
  if(req.method!=='GET')return reply(res,405,{error:'GET only'})
  const base=process.env.VITE_SUPABASE_URL
  const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!base||!key)return reply(res,503,{error:'Menu service is not configured'})
  try{
    const headers={apikey:key,Authorization:'Bearer '+key}
    const [settingsRes,menuRes]=await Promise.all([
      fetch(new URL('/rest/v1/restaurant_settings',base).toString()+'?select=restaurant_name,slogan,currency&limit=1',{headers}),
      fetch(new URL('/rest/v1/menu_items',base).toString()+'?select=id,category_id,name_en,name_om,name_am,description_en,description_om,description_am,price,image_url,is_available&is_available=eq.true&order=name_en.asc&limit=100',{headers})
    ])
    if(!settingsRes.ok||!menuRes.ok)throw new Error('Restaurant menu unavailable')
    const [settings,items]=await Promise.all([settingsRes.json(),menuRes.json()])
    return reply(res,200,{restaurant:settings[0]||{restaurant_name:'MILKI AI SMART RESTAURANT',slogan:'Order Easy. Eat Happy.',currency:'ETB'},items:items.map(x=>({...x,price:Number(x.price)}))})
  }catch(e){console.error('Menu API:',e.message);return reply(res,500,{error:'Menu could not be loaded'})}
}