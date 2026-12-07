const GATEWAY_URL='https://ai-gateway.vercel.sh/v1/chat/completions'
const MODEL='alibaba/qwen3.5-flash'
function send(res,status,data){res.status(status).json(data)}
async function loadMenu(restaurantSlug){
  const base=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!base||!key)throw new Error('Menu service is not configured')
  const headers={apikey:key,Authorization:'Bearer '+key}
  const settingsUrl=new URL('/rest/v1/restaurant_settings',base)
  settingsUrl.searchParams.set('select','id,restaurant_name')
  settingsUrl.searchParams.set('slug','eq.'+restaurantSlug)
  settingsUrl.searchParams.set('limit','1')
  const settingsRes=await fetch(settingsUrl,{headers})
  if(!settingsRes.ok)throw new Error('Restaurant not found')
  const restaurant=(await settingsRes.json())[0]
  if(!restaurant)throw new Error('Restaurant not found')
  const url=new URL('/rest/v1/menu_items',base)
  url.searchParams.set('select','id,name_en,name_om,name_am,description_en,description_om,description_am,price,is_available')
  url.searchParams.set('restaurant_id','eq.'+restaurant.id)
  url.searchParams.set('is_available','eq.true')
  url.searchParams.set('limit','100')
  const r=await fetch(url,{headers});if(!r.ok)throw new Error('Food menu unavailable')
  return (await r.json()).map(x=>({...x,price:Number(x.price)}))
}
export default async function handler(req,res){
  if(req.method!=='POST')return send(res,405,{error:'POST only'})
  const {text,language='en',history=[],restaurant='milki-ai-smart-restaurant'}=req.body||{}
  if(typeof text!=='string'||!text.trim()||text.length>1000)return send(res,400,{error:'Please enter a short question.'})
  if(typeof restaurant!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(restaurant))return send(res,400,{error:'Invalid restaurant link.'})
  const token=process.env.VERCEL_OIDC_TOKEN||process.env.AI_GATEWAY_API_KEY
  if(!token)return send(res,503,{error:'Milki AI is being connected. Please try again soon.'})
  try{
    const menu=await loadMenu(restaurant)
    if(!menu.length)return send(res,200,{reply:language==='om'?'Amma menu irratti nyaanni hin galmoofne. Abbaa restaurant menu akka galchu gaafadhu.':language==='am'?'በአሁኑ ጊዜ ምናሌ አልተጨመረም።':'The restaurant has not added menu items yet.',items:[]})
    const languageName={en:'English',om:'Afaan Oromoo',am:'Amharic'}[language]||'English'
    const system=`You are Milki AI, a friendly restaurant food assistant. Reply in ${languageName}. Use only this live menu data: ${JSON.stringify(menu)}. Never invent foods, descriptions, prices or availability. Prices are ETB. If a menu item's translation is absent, use its English name. Do not invent a restaurant or item. If asked to place an order, explain that the customer can add menu items to the cart and press Confirm Order. You do not place orders. Return ONLY JSON: {"reply":"short response","items":[{"menu_item_id":"exact menu id","quantity":1}]}. Return only IDs from the menu. Keep items empty if no exact match. Do not include prices in reply text; interface displays database prices.`
    const safeHistory=Array.isArray(history)?history.slice(-8).filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').map(m=>({role:m.role,content:m.content.slice(0,1000)})):[]
    const r=await fetch(GATEWAY_URL,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.AI_GATEWAY_MODEL||MODEL,messages:[{role:'system',content:system},...safeHistory,{role:'user',content:text}],temperature:.2,max_tokens:400})})
    if(!r.ok){console.error('AI Gateway status:',r.status,(await r.text()).slice(0,300));return send(res,502,{error:'Milki AI is temporarily unavailable.'})}
    const data=await r.json(),raw=data.choices?.[0]?.message?.content
    if(typeof raw!=='string')throw new Error('Empty AI response')
    const parsed=JSON.parse(raw.trim().replace(/^```(?:json)?\\s*/i,'').replace(/\\s*```$/,''))
    const byId=new Map(menu.map(x=>[x.id,x]))
    const items=Array.isArray(parsed.items)?parsed.items.slice(0,6).flatMap(x=>{const m=byId.get(x.menu_item_id);return m?[{menu_item_id:m.id,name_en:m.name_en,name_om:m.name_om,name_am:m.name_am,price:m.price,quantity:Math.max(1,Math.min(10,Math.floor(Number(x.quantity)||1)))}]:[]}):[]
    return send(res,200,{reply:String(parsed.reply||'What would you like to eat?').slice(0,1000),items})
  }catch(e){console.error('Milki AI error:',e.message);return send(res,500,{error:'Milki AI could not answer right now.'})}
}