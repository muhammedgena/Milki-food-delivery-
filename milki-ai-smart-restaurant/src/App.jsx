import { useEffect, useState } from 'react'

const words = {
  en: {tag:'YOUR RESTAURANT. YOUR AI.',title:'Good food, made easy.',sub:'See the menu, ask Milki AI, and order in a few simple steps.',menu:'Today’s menu',ask:'Ask Milki AI',placeholder:'What would you like to eat?',send:'Send',hello:'Hi! I can help you choose from the restaurant menu.',loading:'Milki is thinking…',empty:'Menu is loading. Please try again.',price:'ETB',available:'Available',unavailable:'Not available',error:'Sorry, Milki AI is unavailable right now.'},
  om: {tag:'RESTAURANT KEE, AI KEE.',title:'Nyaata salphaatti filadhu.',sub:'Menu ilaali, Milki AI gaafadhu, tarkaanfii muraasaan ajajii.',menu:'Menu har’aa',ask:'Milki AI gaafadhu',placeholder:'Nyaata akkamii barbaadda?',send:'Ergi',hello:'Akkam! Menu keessaa nyaata filachuuf si gargaara.',loading:'Milki yaadaa jira…',empty:'Menu fe’amaa jira. Maaloo irra deebi’i.',price:'ETB',available:'Ni jira',unavailable:'Hin jiru',error:'Dhiifama, Milki AI amma hin hojjetu.'},
  am: {tag:'ምግብ ቤትዎ። የእርስዎ AI።',title:'ጣፋጭ ምግብ በቀላሉ።',sub:'ምናሌውን ይመልከቱ፣ Milki AI ይጠይቁ፣ በቀላሉ ይዘዙ።',menu:'የዛሬ ምናሌ',ask:'Milki AI ይጠይቁ',placeholder:'ምን መብላት ይፈልጋሉ?',send:'ላክ',hello:'ሰላም! ከምናሌው ምግብ እንዲመርጡ እረዳዎታለሁ።',loading:'Milki እያሰበ ነው…',empty:'ምናሌው እየተጫነ ነው። እባክዎ ይሞክሩ።',price:'ETB',available:'አለ',unavailable:'የለም',error:'ይቅርታ፣ Milki AI አሁን አይሰራም።'}
}

export default function App() {
  const [lang,setLang]=useState('en')
  const [menu,setMenu]=useState([])
  const [messages,setMessages]=useState([])
  const [input,setInput]=useState('')
  const [busy,setBusy]=useState(false)
  const [loadError,setLoadError]=useState(false)
  const t=words[lang]
  useEffect(()=>{fetch('/api/menu').then(r=>r.ok?r.json():Promise.reject()).then(d=>setMenu(d.items||[])).catch(()=>setLoadError(true))},[])
  async function send(e){
    e.preventDefault(); const text=input.trim(); if(!text||busy)return
    const history=messages.slice(-8)
    setMessages(m=>[...m,{role:'user',content:text}]);setInput('');setBusy(true)
    try{
      const r=await fetch('/api/milki-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,history,language:lang})})
      const d=await r.json();if(!r.ok)throw new Error(d.error||t.error)
      setMessages(m=>[...m,{role:'assistant',content:d.reply||t.hello,items:d.items||[]}])
    }catch{setMessages(m=>[...m,{role:'assistant',content:t.error}])}finally{setBusy(false)}
  }
  return <main className="shell">
    <header className="top"><a className="brand" href="#"><span className="brandmark">M</span><span>MILKI <b>AI</b><small>SMART RESTAURANT</small></span></a><select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="om">Afaan Oromoo</option><option value="am">አማርኛ</option></select></header>
    <section className="hero"><div className="hero-copy"><span className="eyebrow">✦ {t.tag}</span><h1>{t.title}</h1><p>{t.sub}</p><a className="hero-link" href="#menu">{t.menu} <span>↓</span></a></div><div className="hero-art"><div className="plate"><div className="food">🍽️</div></div><span className="spark s1">✦</span><span className="spark s2">✧</span><span className="art-note">Fresh • Simple • Delicious</span></div></section>
    <section id="menu" className="menu-section"><div className="section-heading"><div><span className="eyebrow">MADE WITH CARE</span><h2>{t.menu}</h2></div><span className="count">{menu.length} items</span></div>
      {loadError?<p className="empty">{t.empty}</p>:<div className="menu-grid">{menu.map(item=><article className="food-card" key={item.id}><div className="food-photo">{item.image_url?<img src={item.image_url} alt={item.name}/>:<span>🍲</span>}</div><div className="food-info"><div><h3>{item.name}</h3><p>{item.restaurant||'Restaurant'}</p></div><strong>{Number(item.price).toLocaleString()} <small>ETB</small></strong></div></article>)}</div>}
    </section>
    <section className="ai-section" id="ai"><div className="ai-intro"><span className="ai-orb">✦</span><span className="eyebrow">YOUR FRIENDLY FOOD GUIDE</span><h2>{t.ask}</h2><p>{t.hello}</p></div><div className="chat"><div className="chat-messages">{messages.length===0?<div className="bubble bot">{t.hello}</div>:messages.map((m,i)=><div key={i} className={'bubble '+(m.role==='user'?'user':'bot')}>{m.content}{m.items?.length>0&&<div className="suggestions">{m.items.map(x=><div key={x.menu_item_id} className="suggestion"><b>{x.name}</b><span>{Number(x.price).toLocaleString()} ETB</span></div>)}</div>}</div>)}{busy&&<div className="bubble bot">{t.loading}</div>}</div><form className="chat-form" onSubmit={send}><input value={input} onChange={e=>setInput(e.target.value)} placeholder={t.placeholder} maxLength={1000}/><button disabled={busy||!input.trim()}>{t.send} ↗</button></form></div></section>
    <footer>© {new Date().getFullYear()} MILKI AI SMART RESTAURANT <span>Simple for Everyone.</span></footer>
  </main>
}