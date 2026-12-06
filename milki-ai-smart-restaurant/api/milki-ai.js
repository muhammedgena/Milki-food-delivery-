const GATEWAY_URL='https://ai-gateway.vercel.sh/v1/chat/completions'
const MODEL='alibaba/qwen3.5-flash'
function send(res,status,data){res.status(status).json(data)}
async function loadMenu(){
  const base=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!base||!key)throw new Error('Menu service is not configured')
  const headers={apikey:key,Authorization:'Bearer '+key}
  const vr=new URL('/rest/v1/vendors',base);vr.searchParams.set('select','id,business_name,city');vr.searchParams.set('status','eq.approved')
  const a=await fetch(vr,{headers});if(!a.ok)throw new Error('Restaurant menu unavailable')
  const vendors=await a.json();const ids=vendors.map(v=>v.id)
  if(!ids.length)return []
  const mr=new URL('/rest/v1/menu_items',base);mr.searchParams.set('select','id,vendor_id,name,category,description,price');mr.searchParams.set('available','eq.true');mr.searchParams.set('vendor_id','in.('+ids.join(',')+')');mr.searchParams.set('limit','60')
  const b=await fetch(mr,{headers});if(!b.ok)throw new Error('Food menu unavailable')
  const rows=await b.json(),map=new Map(vendors.map(v=>[v.id,v]))
  return rows.filter(x=>map.has(x.vendor_id)).map(x=>({id:x.id,vendor_id:x.vendor_id,vendor:map.get(x.vendor_id).business_name,name:x.name,category:x.category,description:x.description||'',price:Number(x.price)}))
}
export default async function handler(req,res){
  if(req.method!=='POST')return send(res,405,{error:'POST only'})
  const {text,language='en',history=[]}=req.body||{}
  if(typeof text!=='string'||!text.trim()||text.length>1000)return send(res,400,{error:'Please enter a short question.'})
  const token=process.env.VERCEL_OIDC_TOKEN||process.env.AI_GATEWAY_API_KEY
  if(!token)return send(res,503,{error:'Milki AI is being connected. Please try again soon.'})
  try{
    const menu=await loadMenu()
    if(!menu.length)return send(res,200,{reply:language==='om'?'Amma menu irratti nyaata hin jiru.':'There are no available menu items right now.',items:[]})
    const languageName={en:'English',om:'Afaan Oromoo',am:'Amharic'}[language]||'English'
    const system=`You are Milki AI, a friendly restaurant food assistant. Reply in ${languageName}. Keep answers short and welcoming. Use only this live menu: ${JSON.stringify(menu)}. Never invent foods, prices, restaurants or availability. Prices are ETB. If asked about a specific item's price or availability, return that exact item with quantity 1 for display only. If customer asks to order, suggest matching menu item IDs and quantities, but never submit an order. Ask one short question if unclear. Return ONLY JSON: {"reply":"short response","items":[{"menu_item_id":"exact menu id","quantity":1}]}. Do not put numeric prices in reply text; the interface displays verified prices.`
    const safeHistory=Array.isArray(history)?history.slice(-8).filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').map(m=>({role:m.role,content:m.content.slice(0,1000)})):[]
    const r=await fetch(GATEWAY_URL,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.AI_GATEWAY_MODEL||MODEL,messages:[{role:'system',content:system},...safeHistory,{role:'user',content:text}],temperature:.2,max_tokens:400})})
    if(!r.ok){console.error('AI Gateway status:',r.status,(await r.text()).slice(0,300));return send(res,502,{error:'Milki AI is temporarily unavailable.'})}
    const data=await r.json(),raw=data.choices?.[0]?.message?.content
    if(typeof raw!=='string')throw new Error('Empty AI response')
    const parsed=JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))
    const byId=new Map(menu.map(x=>[x.id,x]))
    const items=Array.isArray(parsed.items)?parsed.items.slice(0,6).flatMap(x=>{const m=byId.get(x.menu_item_id);return m?[{menu_item_id:m.id,name:m.name,price:m.price,quantity:Math.max(1,Math.min(10,Math.floor(Number(x.quantity)||1)))}]:[]}):[]
    return send(res,200,{reply:String(parsed.reply||'What would you like to eat?').slice(0,1000),items})
  }catch(e){console.error('Milki AI error:',e.message);return send(res,500,{error:'Milki AI could not answer right now.'})}
}