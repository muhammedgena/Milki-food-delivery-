import { useEffect, useMemo, useState } from 'react'

const words = {
  en: {tag:'YOUR RESTAURANT. YOUR AI.',title:'Good food, made easy.',sub:'See the menu, ask Milki AI, and order in a few simple steps.',menu:'Today’s menu',ask:'Ask Milki AI',placeholder:'What would you like to eat?',send:'Send',hello:'Hi! I can help you choose from the restaurant menu.',loading:'Milki is thinking…',empty:'The restaurant has not added menu items yet.',price:'ETB',add:'Add to order',cart:'Your order',remove:'Remove',confirm:'Confirm order',name:'Your name (optional)',notes:'Order notes (optional)',pay:'Pay at the restaurant after your meal.',success:'Order received! Order number:',error:'Your order could not be sent. Please try again.',added:'Added to your order.',items:'items',available:'Available',unavailable:'Not available',aiError:'Sorry, Milki AI is unavailable right now.',total:'Total',noItems:'Your order is empty.',working:'Sending…'}, 
  om: {tag:'RESTAURANT KEE, AI KEE.',title:'Nyaata salphaatti filadhu.',sub:'Menu ilaali, Milki AI gaafadhu, tarkaanfii muraasaan ajajii.',menu:'Menu har’aa',ask:'Milki AI gaafadhu',placeholder:'Nyaata akkamii barbaadda?',send:'Ergi',hello:'Akkam! Menu keessaa nyaata filachuuf si gargaara.',loading:'Milki yaadaa jira…',empty:'Abbaan restaurant menu hin galchine.',price:'ETB',add:'Ajaja irratti dabali',cart:'Ajaja kee',remove:'Haqi',confirm:'Ajaja mirkaneessi',name:'Maqaa kee (dirqama miti)',notes:'Yaada dabalataa (dirqama miti)',pay:'Erga nyaattee booda restaurant keessatti kaffalta.',success:'Ajajni fudhatame! Lakkoofsa ajajaa:',error:'Ajaja erguun hin milkoofne. Irra deebi’i.',added:'Ajaja kee irratti dabalame.',items:'nyaata',available:'Ni jira',unavailable:'Hin jiru',aiError:'Dhiifama, Milki AI amma hin hojjetu.',total:'Waliigala',noItems:'Ajajni kee duwwaa dha.',working:'Ergaa jira…'},
  am: {tag:'ምግብ ቤትዎ። የእርስዎ AI።',title:'ጣፋጭ ምግብ በቀላሉ።',sub:'ምናሌውን ይመልከቱ፣ Milki AI ይጠይቁ፣ በቀላሉ ይዘዙ።',menu:'የዛሬ ምናሌ',ask:'Milki AI ይጠይቁ',placeholder:'ምን መብላት ይፈልጋሉ?',send:'ላክ',hello:'ሰላም! ከምናሌው ምግብ እንዲመርጡ እረዳዎታለሁ።',loading:'Milki እያሰበ ነው…',empty:'ምግብ ቤቱ ገና ምናሌ አላስገባም።',price:'ETB',add:'ወደ ትዕዛዝ ጨምር',cart:'ትዕዛዝዎ',remove:'አስወግድ',confirm:'ትዕዛዙን አረጋግጥ',name:'ስምዎ (አማራጭ)',notes:'ተጨማሪ ማስታወሻ (አማራጭ)',pay:'ከምግብዎ በኋላ በምግብ ቤቱ ይክፈሉ።',success:'ትዕዛዙ ተቀብሏል! ቁጥር:',error:'ትዕዛዙን መላክ አልተቻለም። እንደገና ይሞክሩ።',added:'ወደ ትዕዛዝዎ ተጨምሯል።',items:'እቃዎች',available:'አለ',unavailable:'የለም',aiError:'ይቅርታ፣ Milki AI አሁን አይሰራም።',total:'ጠቅላላ',noItems:'ትዕዛዝዎ ባዶ ነው።',working:'በመላክ ላይ…'}
}

function itemName(item,lang){return (lang==='om'&&item.name_om)||(lang==='am'&&item.name_am)||item.name_en}
function itemDescription(item,lang){return (lang==='om'&&item.description_om)||(lang==='am'&&item.description_am)||item.description_en||''}

export default function App() {
  const [lang,setLang]=useState('en')
  const [menu,setMenu]=useState([])
  const [restaurant,setRestaurant]=useState(null)
  const [messages,setMessages]=useState([])
  const [input,setInput]=useState('')
  const [busy,setBusy]=useState(false)
  const [loadError,setLoadError]=useState(false)
  const [cart,setCart]=useState([])
  const [customerName,setCustomerName]=useState('')
  const [notes,setNotes]=useState('')
  const [placing,setPlacing]=useState(false)
  const [notice,setNotice]=useState('')
  const [tableId,setTableId]=useState('')
  const t=words[lang]
  useEffect(()=>{
    setTableId(new URLSearchParams(window.location.search).get('table_id')||'')
    fetch('/api/menu').then(r=>r.ok?r.json():Promise.reject()).then(d=>{setMenu(d.items||[]);setRestaurant(d.restaurant||null)}).catch(()=>setLoadError(true))
  },[])
  const total=useMemo(()=>cart.reduce((sum,x)=>sum+x.price*x.quantity,0),[cart])
  function addItem(id,quantity=1){
    const item=menu.find(x=>x.id===id);if(!item)return
    setCart(old=>{const found=old.find(x=>x.id===id);return found?old.map(x=>x.id===id?{...x,quantity:Math.min(20,x.quantity+quantity)}:x):[...old,{...item,quantity}]})
    setNotice(t.added)
  }
  function changeQty(id,delta){setCart(old=>old.map(x=>x.id===id?{...x,quantity:Math.max(0,Math.min(20,x.quantity+delta))}:x).filter(x=>x.quantity>0))}
  async function placeOrder(){
    if(!cart.length||placing)return
    setPlacing(true);setNotice('')
    try{
      const r=await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:cart.map(x=>({menu_item_id:x.id,quantity:x.quantity})),customer_name:customerName,table_id:tableId||null,notes})})
      const d=await r.json();if(!r.ok)throw new Error(d.error||t.error)
      setNotice(t.success+' #'+d.order_number+' · '+Number(d.total_amount).toLocaleString()+' ETB')
      setCart([]);setCustomerName('');setNotes('')
    }catch(e){setNotice(e.message||t.error)}finally{setPlacing(false)}
  }
  async function send(e){
    e.preventDefault();const text=input.trim();if(!text||busy)return
    const history=messages.slice(-8)
    setMessages(m=>[...m,{role:'user',content:text}]);setInput('');setBusy(true)
    try{
      const r=await fetch('/api/milki-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,history,language:lang})})
      const d=await r.json();if(!r.ok)throw new Error(d.error||t.aiError)
      setMessages(m=>[...m,{role:'assistant',content:d.reply||t.hello,items:d.items||[]}])
    }catch{setMessages(m=>[...m,{role:'assistant',content:t.aiError}])}finally{setBusy(false)}
  }
  return <main className="shell">
    <header className="top"><a className="brand" href="#"><span className="brandmark">M</span><span>MILKI <b>AI</b><small>SMART RESTAURANT</small></span></a><select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="om">Afaan Oromoo</option><option value="am">አማርኛ</option></select></header>
    <section className="hero"><div className="hero-copy"><span className="eyebrow">✦ {t.tag}</span><h1>{t.title}</h1><p>{t.sub}</p><a className="hero-link" href="#menu">{t.menu} <span>↓</span></a></div><div className="hero-art"><div className="plate"><div className="food">🍽️</div></div><span className="spark s1">✦</span><span className="spark s2">✧</span><span className="art-note">Scan • Talk • Choose • Confirm</span></div></section>
    <section id="menu" className="menu-section"><div className="section-heading"><div><span className="eyebrow">{restaurant?.restaurant_name||'MILKI AI SMART RESTAURANT'}</span><h2>{t.menu}</h2></div><span className="count">{menu.length} {t.items}</span></div>
      {loadError?<p className="empty">{t.empty}</p>:menu.length===0?<p className="empty">{t.empty}</p>:<div className="menu-grid">{menu.map(item=><article className="food-card" key={item.id}><div className="food-photo">{item.image_url?<img src={item.image_url} alt={itemName(item,lang)}/>:<span>🍲</span>}</div><div className="food-info"><div><h3>{itemName(item,lang)}</h3><p>{itemDescription(item,lang)}</p></div><strong>{Number(item.price).toLocaleString()} <small>ETB</small></strong></div><button className="add-button" onClick={()=>addItem(item.id)}>{t.add} +</button></article>)}</div>}
    </section>
    <section className="order-section" id="order"><div className="order-heading"><div><span className="eyebrow">✦ ORDER WITH CONFIDENCE</span><h2>{t.cart}</h2></div><span className="count">{cart.reduce((n,x)=>n+x.quantity,0)} {t.items}</span></div>
      {cart.length===0?<p className="empty">{t.noItems}</p>:<><div className="cart-lines">{cart.map(x=><div className="cart-line" key={x.id}><span>{itemName(x,lang)}</span><div className="qty"><button onClick={()=>changeQty(x.id,-1)} aria-label="Decrease">−</button><b>{x.quantity}</b><button onClick={()=>changeQty(x.id,1)} aria-label="Increase">+</button></div><strong>{(x.price*x.quantity).toLocaleString()} ETB</strong></div>)}</div><div className="cart-total"><b>{t.total}</b><strong>{total.toLocaleString()} ETB</strong></div><div className="order-fields"><input value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder={t.name} maxLength={100}/><textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder={t.notes} maxLength={500}/></div><p className="payment-note">{t.pay}</p><button className="confirm-button" onClick={placeOrder} disabled={placing}>{placing?t.working:t.confirm}</button></>}
      {notice&&<p className="order-notice" role="status">{notice}</p>}
    </section>
    <section className="ai-section" id="ai"><div className="ai-intro"><span className="ai-orb">✦</span><span className="eyebrow">YOUR FRIENDLY FOOD GUIDE</span><h2>{t.ask}</h2><p>{t.hello}</p></div><div className="chat"><div className="chat-messages">{messages.length===0?<div className="bubble bot">{t.hello}</div>:messages.map((m,i)=><div key={i} className={'bubble '+(m.role==='user'?'user':'bot')}>{m.content}{m.items?.length>0&&<div className="suggestions">{m.items.map(x=><div key={x.menu_item_id} className="suggestion"><span><b>{itemName(x,lang)}</b> · {Number(x.price).toLocaleString()} ETB</span><button onClick={()=>addItem(x.menu_item_id,x.quantity)}>{t.add} +</button></div>)}</div>}</div>)}{busy&&<div className="bubble bot">{t.loading}</div>}</div><form className="chat-form" onSubmit={send}><input value={input} onChange={e=>setInput(e.target.value)} placeholder={t.placeholder} maxLength={1000}/><button disabled={busy||!input.trim()}>{t.send} ↗</button></form></div></section>
    <footer>© {new Date().getFullYear()} MILKI AI SMART RESTAURANT <span>Order Easy. Eat Happy.</span></footer>
  </main>
}