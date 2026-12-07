import { useEffect, useMemo, useState } from 'react'

const words = {
  en: {tag:'FOOD & HOSPITALITY, MADE EASY.',title:'Good food, made easy.',sub:'Discover food, drinks and hospitality services, ask Milki AI, and order with ease.',menu:'Today’s menu',ask:'Ask Milki AI',placeholder:'What would you like to eat?',send:'Send',hello:'Hi! I can help you choose from the restaurant menu.',loading:'Milki is thinking…',empty:'The restaurant has not added menu items yet.',price:'ETB',add:'Add to order',cart:'Your order',remove:'Remove',confirm:'Confirm order',name:'Your name (optional)',notes:'Order notes (optional)',pay:'Pay at the restaurant after your meal.',success:'Order received! Order number:',error:'Your order could not be sent. Please try again.',added:'Added to your order.',items:'items',available:'Available',unavailable:'Not available',aiError:'Sorry, Milki AI is unavailable right now.',total:'Total',noItems:'Your order is empty.',working:'Sending…'}, 
  om: {tag:'NYAATAA FI KEESSUMMUMMAA, BAKKA TOKKO.',title:'Nyaata salphaatti filadhu.',sub:'Nyaata, dhugaatii fi tajaajila keessummummaa ilaali; Milki AI gaafadhu, salphaatti ajaji.',menu:'Menu har’aa',ask:'Milki AI gaafadhu',placeholder:'Nyaata akkamii barbaadda?',send:'Ergi',hello:'Akkam! Menu keessaa nyaata filachuuf si gargaara.',loading:'Milki yaadaa jira…',empty:'Abbaan restaurant menu hin galchine.',price:'ETB',add:'Ajaja irratti dabali',cart:'Ajaja kee',remove:'Haqi',confirm:'Ajaja mirkaneessi',name:'Maqaa kee (dirqama miti)',notes:'Yaada dabalataa (dirqama miti)',pay:'Erga nyaattee booda restaurant keessatti kaffalta.',success:'Ajajni fudhatame! Lakkoofsa ajajaa:',error:'Ajaja erguun hin milkoofne. Irra deebi’i.',added:'Ajaja kee irratti dabalame.',items:'nyaata',available:'Ni jira',unavailable:'Hin jiru',aiError:'Dhiifama, Milki AI amma hin hojjetu.',total:'Waliigala',noItems:'Ajajni kee duwwaa dha.',working:'Ergaa jira…'},
  am: {tag:'ምግብ ቤትዎ። የእርስዎ AI።',title:'ጣፋጭ ምግብ በቀላሉ።',sub:'ምግብ፣ መጠጥ እና የእንግዳ አቀባበል አገልግሎቶችን ያግኙ፣ Milki AI ይጠይቁ።',menu:'የዛሬ ምናሌ',ask:'Milki AI ይጠይቁ',placeholder:'ምን መብላት ይፈልጋሉ?',send:'ላክ',hello:'ሰላም! ከምናሌው ምግብ እንዲመርጡ እረዳዎታለሁ።',loading:'Milki እያሰበ ነው…',empty:'ምግብ ቤቱ ገና ምናሌ አላስገባም።',price:'ETB',add:'ወደ ትዕዛዝ ጨምር',cart:'ትዕዛዝዎ',remove:'አስወግድ',confirm:'ትዕዛዙን አረጋግጥ',name:'ስምዎ (አማራጭ)',notes:'ተጨማሪ ማስታወሻ (አማራጭ)',pay:'ከምግብዎ በኋላ በምግብ ቤቱ ይክፈሉ።',success:'ትዕዛዙ ተቀብሏል! ቁጥር:',error:'ትዕዛዙን መላክ አልተቻለም። እንደገና ይሞክሩ።',added:'ወደ ትዕዛዝዎ ተጨምሯል።',items:'እቃዎች',available:'አለ',unavailable:'የለም',aiError:'ይቅርታ፣ Milki AI አሁን አይሰራም።',total:'ጠቅላላ',noItems:'ትዕዛዝዎ ባዶ ነው።',working:'በመላክ ላይ…'}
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
  const [ownerOpen,setOwnerOpen]=useState(false)
  const restaurantSlug=new URLSearchParams(window.location.search).get('restaurant')||'milki-ai-smart-restaurant'
  const t=words[lang]
  useEffect(()=>{
    setTableId(new URLSearchParams(window.location.search).get('table_id')||'')
    fetch('/api/menu?restaurant='+encodeURIComponent(restaurantSlug)).then(r=>r.ok?r.json():Promise.reject()).then(d=>{setMenu(d.items||[]);setRestaurant(d.restaurant||null)}).catch(()=>setLoadError(true))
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
      const r=await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:cart.map(x=>({menu_item_id:x.id,quantity:x.quantity})),customer_name:customerName,table_id:tableId||null,notes,restaurant:restaurantSlug})})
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
      const r=await fetch('/api/milki-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,history,language:lang,restaurant:restaurantSlug})})
      const d=await r.json();if(!r.ok)throw new Error(d.error||t.aiError)
      setMessages(m=>[...m,{role:'assistant',content:d.reply||t.hello,items:d.items||[]}])
    }catch{setMessages(m=>[...m,{role:'assistant',content:t.aiError}])}finally{setBusy(false)}
  }
  return <main className="shell">
    <header className="top"><a className="brand" href="#"><span className="brandmark">M</span><span>MILKI <b>FOOD</b><small>HUB</small></span></a><button className="owner-link" onClick={()=>setOwnerOpen(true)}>Owner</button><select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="om">Afaan Oromoo</option><option value="am">አማርኛ</option></select></header>
    {ownerOpen&&<OwnerPanel onClose={()=>setOwnerOpen(false)} />}
    <section className="hero"><div className="hero-copy"><span className="eyebrow">✦ {t.tag}</span><h1>{t.title}</h1><p>{t.sub}</p><a className="hero-link" href="#menu">{t.menu} <span>↓</span></a></div><div className="hero-art"><div className="plate"><div className="food">🍽️</div></div><span className="spark s1">✦</span><span className="spark s2">✧</span><span className="art-note">Scan • Talk • Choose • Confirm</span></div></section>
    <section id="menu" className="menu-section"><div className="section-heading"><div><span className="eyebrow">{restaurant?.restaurant_name||'MILKI FOOD HUB'}</span><h2>{t.menu}</h2></div><span className="count">{menu.length} {t.items}</span></div>
      {loadError?<p className="empty">{t.empty}</p>:menu.length===0?<p className="empty">{t.empty}</p>:<div className="menu-grid">{menu.map(item=><article className="food-card" key={item.id}><div className="food-photo">{item.image_url?<img src={item.image_url} alt={itemName(item,lang)}/>:<span>🍲</span>}</div><div className="food-info"><div><h3>{itemName(item,lang)}</h3><p>{itemDescription(item,lang)}</p></div><strong>{Number(item.price).toLocaleString()} <small>ETB</small></strong></div><button className="add-button" onClick={()=>addItem(item.id)}>{t.add} +</button></article>)}</div>}
    </section>
    <section className="order-section" id="order"><div className="order-heading"><div><span className="eyebrow">✦ ORDER WITH CONFIDENCE</span><h2>{t.cart}</h2></div><span className="count">{cart.reduce((n,x)=>n+x.quantity,0)} {t.items}</span></div>
      {cart.length===0?<p className="empty">{t.noItems}</p>:<><div className="cart-lines">{cart.map(x=><div className="cart-line" key={x.id}><span>{itemName(x,lang)}</span><div className="qty"><button onClick={()=>changeQty(x.id,-1)} aria-label="Decrease">−</button><b>{x.quantity}</b><button onClick={()=>changeQty(x.id,1)} aria-label="Increase">+</button></div><strong>{(x.price*x.quantity).toLocaleString()} ETB</strong></div>)}</div><div className="cart-total"><b>{t.total}</b><strong>{total.toLocaleString()} ETB</strong></div><div className="order-fields"><input value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder={t.name} maxLength={100}/><textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder={t.notes} maxLength={500}/></div><p className="payment-note">{t.pay}</p><button className="confirm-button" onClick={placeOrder} disabled={placing}>{placing?t.working:t.confirm}</button></>}
      {notice&&<p className="order-notice" role="status">{notice}</p>}
    </section>
    <section className="ai-section" id="ai"><div className="ai-intro"><span className="ai-orb">✦</span><span className="eyebrow">YOUR FRIENDLY FOOD GUIDE</span><h2>{t.ask}</h2><p>{t.hello}</p></div><div className="chat"><div className="chat-messages">{messages.length===0?<div className="bubble bot">{t.hello}</div>:messages.map((m,i)=><div key={i} className={'bubble '+(m.role==='user'?'user':'bot')}>{m.content}{m.items?.length>0&&<div className="suggestions">{m.items.map(x=><div key={x.menu_item_id} className="suggestion"><span><b>{itemName(x,lang)}</b> · {Number(x.price).toLocaleString()} ETB</span><button onClick={()=>addItem(x.menu_item_id,x.quantity)}>{t.add} +</button></div>)}</div>}</div>)}{busy&&<div className="bubble bot">{t.loading}</div>}</div><form className="chat-form" onSubmit={send}><input value={input} onChange={e=>setInput(e.target.value)} placeholder={t.placeholder} maxLength={1000}/><button disabled={busy||!input.trim()}>{t.send} ↗</button></form></div></section>
    <footer>© {new Date().getFullYear()} MILKI FOOD HUB <span>Food, Drinks & Hospitality in One Place</span></footer>
  </main>
}

function OwnerPanel({onClose}){
  const [email,setEmail]=useState('mohammedgena@gmail.com')
  const [signup,setSignup]=useState(false)
  const [password,setPassword]=useState('')
  const [session,setSession]=useState(()=>{try{return JSON.parse(localStorage.getItem('milki-owner-session')||'null')}catch{return null}})
  const [owner,setOwner]=useState(null)
  const [restaurants,setRestaurants]=useState([])
  const [restaurantName,setRestaurantName]=useState('')
  const [restaurantSlug,setRestaurantSlug]=useState('')
  const [restaurantPhone,setRestaurantPhone]=useState('')
  const [restaurantAddress,setRestaurantAddress]=useState('')
  const [businessType,setBusinessType]=useState('restaurant')
  const [creating,setCreating]=useState(false)
  const [items,setItems]=useState([])
  const [orders,setOrders]=useState([])
  const [rooms,setRooms]=useState([])
  const [bookings,setBookings]=useState([])
  const [roomName,setRoomName]=useState('')
  const [roomType,setRoomType]=useState('Standard')
  const [roomRate,setRoomRate]=useState('')
  const [roomCapacity,setRoomCapacity]=useState('2')
  const [roomDescription,setRoomDescription]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [tab,setTab]=useState('orders')
  const [editing,setEditing]=useState(null)
  const [name,setName]=useState('')
  const [price,setPrice]=useState('')
  const [image,setImage]=useState('')
  const [photo,setPhoto]=useState(null)
  const [available,setAvailable]=useState(true)
  const [trackStock,setTrackStock]=useState(false)
  const [stockQuantity,setStockQuantity]=useState('0')
  const [unitLabel,setUnitLabel]=useState('item')
  const base=import.meta.env.VITE_SUPABASE_URL
  const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

  async function api(path,options={},tokenSession=session){
    const r=await fetch(base+'/rest/v1/'+path,{...options,headers:{apikey:key,Authorization:'Bearer '+tokenSession.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(options.headers||{})}})
    const d=await r.json().catch(()=>[])
    if(!r.ok)throw new Error(d.message||d.msg||'Request failed')
    return d
  }

  async function load(tokenSession,preferredId=null){
    setBusy(true);setError('')
    try{
      const r=await fetch(base+'/rest/v1/rpc/get_my_restaurants',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+tokenSession.access_token,'Content-Type':'application/json'},body:'{}'})
      const mine=await r.json()
      if(!r.ok)throw new Error('Could not load your restaurant accounts')
      setRestaurants(mine)
      if(!mine.length){setOwner(null);setItems([]);setOrders([]);return}
      const selected=mine.find(x=>x.id===preferredId)||mine.find(x=>x.id===owner?.id)||mine[0]
      setOwner(selected)
      const filter='restaurant_id=eq.'+encodeURIComponent(selected.id)
      const [mi,ord,roomData,bookingData]=await Promise.all([
        fetch(base+'/rest/v1/menu_items?select=*&'+filter+'&order=created_at.desc',{headers:{apikey:key,Authorization:'Bearer '+tokenSession.access_token}}).then(async x=>{const d=await x.json();if(!x.ok)throw new Error('Could not load menu');return d}),
        fetch(base+'/rest/v1/restaurant_orders?select=*&'+filter+'&order=created_at.desc&limit=100',{headers:{apikey:key,Authorization:'Bearer '+tokenSession.access_token}}).then(async x=>{const d=await x.json();if(!x.ok)throw new Error('Could not load orders');return d}),
        ['hotel','pension'].includes(selected.business_type)?fetch(base+'/rest/v1/hotel_rooms?select=*&'+filter+'&order=created_at.desc',{headers:{apikey:key,Authorization:'Bearer '+tokenSession.access_token}}).then(async x=>{const d=await x.json();if(!x.ok)throw new Error('Could not load rooms');return d}):Promise.resolve([]),
        ['hotel','pension'].includes(selected.business_type)?fetch(base+'/rest/v1/hotel_bookings?select=*&'+filter+'&order=created_at.desc&limit=100',{headers:{apikey:key,Authorization:'Bearer '+tokenSession.access_token}}).then(async x=>{const d=await x.json();if(!x.ok)throw new Error('Could not load bookings');return d}):Promise.resolve([])
      ])
      setItems(Array.isArray(mi)?mi:[]);setOrders(Array.isArray(ord)?ord:[]);setRooms(Array.isArray(roomData)?roomData:[]);setBookings(Array.isArray(bookingData)?bookingData:[])
    }catch(e){setError(e.message);setOwner(null);setItems([]);setOrders([])}
    finally{setBusy(false)}
  }

  useEffect(()=>{if(session)load(session)},[])
  async function login(e){
    e.preventDefault();setBusy(true);setError('');setMessage('')
    try{
      const endpoint=signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password'
      const r=await fetch(base+endpoint,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})})
      const d=await r.json();if(!r.ok)throw new Error(d.msg||d.message||(signup?'Account registration failed':'Sign in failed'))
      if(signup&&!d.access_token){setMessage('Registration received. Check your email to verify your account, then sign in here.');setSignup(false);return}
      const next={access_token:d.access_token,refresh_token:d.refresh_token,user:d.user}
      localStorage.setItem('milki-owner-session',JSON.stringify(next));setSession(next);await load(next)
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }

  async function createRestaurant(e){
    e.preventDefault();if(!session)return
    setBusy(true);setError('');setMessage('')
    const slug=(restaurantSlug||restaurantName).toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
    try{
      await api('rpc/register_restaurant',{method:'POST',body:JSON.stringify({p_restaurant_name:restaurantName.trim(),p_slug:slug,p_phone:restaurantPhone.trim()||null,p_address:restaurantAddress.trim()||null,p_business_type:businessType})})
      setRestaurantName('');setRestaurantSlug('');setRestaurantPhone('');setRestaurantAddress('');setBusinessType('restaurant');setCreating(false)
      setMessage('Business registered successfully.')
      await load(session)
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }

  function logout(){localStorage.removeItem('milki-owner-session');setSession(null);setOwner(null);setRestaurants([]);setItems([]);setOrders([]);setRooms([]);setBookings([])}
  async function saveRoom(e){
    e.preventDefault();if(!owner)return
    setBusy(true);setError('');setMessage('')
    try{
      const payload={restaurant_id:owner.id,room_name:roomName.trim(),room_type:roomType,nightly_rate:Number(roomRate),capacity:Number(roomCapacity),description:roomDescription.trim()||null,updated_at:new Date().toISOString()}
      if(!payload.room_name||!Number.isFinite(payload.nightly_rate)||payload.nightly_rate<0||!Number.isInteger(payload.capacity)||payload.capacity<1)throw new Error('Enter a room name, valid nightly rate and capacity')
      await api('hotel_rooms',{method:'POST',body:JSON.stringify(payload)})
      setRoomName('');setRoomRate('');setRoomCapacity('2');setRoomDescription('');setRoomType('Standard')
      setMessage('Room saved successfully.');await load(session,owner.id)
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function changeBookingStatus(id,status){
    setBusy(true);setError('')
    try{await api('hotel_bookings?id=eq.'+id+'&restaurant_id=eq.'+owner.id,{method:'PATCH',body:JSON.stringify({status,updated_at:new Date().toISOString()})});await load(session,owner.id);setMessage('Booking status updated.')}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  function resetForm(){setEditing(null);setName('');setPrice('');setImage('');setPhoto(null);setAvailable(true);setTrackStock(false);setStockQuantity('0');setUnitLabel('item')}
  async function saveItem(e){
    e.preventDefault();if(!owner)return
    setBusy(true);setError('');setMessage('')
    try{
      let imageUrl=image
      if(photo){
        const ext=(photo.name.split('.').pop()||'jpg').toLowerCase()
        const path=owner.id+'/menu/'+Date.now()+'-'+Math.random().toString(36).slice(2)+'.'+ext
        const upload=await fetch(base+'/storage/v1/object/restaurant-menu/'+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':photo.type,'x-upsert':'true'},body:photo})
        if(!upload.ok)throw new Error('Photo upload failed')
        imageUrl=base+'/storage/v1/object/public/restaurant-menu/'+path
      }
      const payload={restaurant_id:owner.id,name_en:name.trim(),price:Number(price),image_url:imageUrl||null,is_available:available,track_stock:owner.business_type==='food_drink_shop'&&trackStock,stock_quantity:owner.business_type==='food_drink_shop'&&trackStock?Number(stockQuantity):0,unit_label:unitLabel.trim()||'item',updated_at:new Date().toISOString()}
      if(!payload.name_en||!Number.isFinite(payload.price)||payload.price<=0)throw new Error('Enter a product name and valid price')
      if(payload.track_stock&&(!Number.isInteger(payload.stock_quantity)||payload.stock_quantity<0))throw new Error('Enter a valid stock quantity')
      if(editing)await api('menu_items?id=eq.'+editing+'&restaurant_id=eq.'+owner.id,{method:'PATCH',body:JSON.stringify(payload)})
      else await api('menu_items',{method:'POST',body:JSON.stringify(payload)})
      setMessage('Menu saved successfully.');resetForm();await load(session,owner.id)
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function deleteItem(id){
    if(!confirm('Delete this menu item?'))return
    setBusy(true);try{await api('menu_items?id=eq.'+id+'&restaurant_id=eq.'+owner.id,{method:'DELETE'});await load(session,owner.id);setMessage('Menu item deleted.')}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function changeStatus(id,status){
    setBusy(true);setError('')
    try{await api('restaurant_orders?id=eq.'+id+'&restaurant_id=eq.'+owner.id,{method:'PATCH',body:JSON.stringify({status,updated_at:new Date().toISOString()})});await load(session,owner.id)}catch(e){setError(e.message)}finally{setBusy(false)}
  }

  const shareUrl=owner?window.location.origin+window.location.pathname+'?restaurant='+encodeURIComponent(owner.slug):''
  return <div className="owner-backdrop"><section className="owner-panel">
    <header className="owner-head"><div><span className="eyebrow">MILKI FOOD HUB</span><h2>Owner dashboard</h2></div><button className="owner-close" onClick={onClose}>✕</button></header>
    {!session?<form className="owner-login" onSubmit={login}><h3>{signup?'Create owner account':'Owner sign in'}</h3><p>{signup?'Register with your restaurant owner email address.':'Sign in with your restaurant owner account.'}</p><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address"/><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password"/><button className="confirm-button" disabled={busy}>{busy?(signup?'Creating account…':'Signing in…'):(signup?'Create account':'Sign in')}</button><button type="button" className="owner-switch" onClick={()=>setSignup(!signup)}>{signup?'Already registered? Sign in':'New owner? Create account'}</button></form>:
    !owner?<div className="owner-content"><h3>Register your business</h3><p>Choose your business type to create its own menu, orders and public link.</p><form className="owner-item-form" onSubmit={createRestaurant}><input required value={restaurantName} onChange={e=>setRestaurantName(e.target.value)} placeholder="Business name"/><select required value={businessType} onChange={e=>setBusinessType(e.target.value)}><option value="restaurant">Restaurant</option><option value="hotel">Hotel</option><option value="pension">Penisiyon / Guesthouse</option><option value="cafe">Café</option><option value="cafeteria">Cafeteria</option><option value="food_drink_shop">Food &amp; Drinks Shop</option><option value="other">Other</option></select><input value={restaurantSlug} onChange={e=>setRestaurantSlug(e.target.value)} placeholder="Website name (optional)"/><input value={restaurantPhone} onChange={e=>setRestaurantPhone(e.target.value)} placeholder="Phone (optional)"/><input value={restaurantAddress} onChange={e=>setRestaurantAddress(e.target.value)} placeholder="Address (optional)"/><button className="confirm-button" disabled={busy}>{busy?'Registering…':'Register business'}</button></form><button className="owner-switch" onClick={logout}>Sign out</button></div>:
    <><div className="owner-tabs"><button onClick={()=>setTab('orders')} className={tab==='orders'?'active':''}>Orders ({orders.length})</button><button onClick={()=>setTab('menu')} className={tab==='menu'?'active':''}>Menu ({items.length})</button>{['hotel','pension'].includes(owner.business_type)&&<><button onClick={()=>setTab('rooms')} className={tab==='rooms'?'active':''}>Rooms ({rooms.length})</button><button onClick={()=>setTab('bookings')} className={tab==='bookings'?'active':''}>Bookings ({bookings.length})</button></>}<button onClick={()=>setCreating(!creating)}>+ Restaurant</button><button onClick={logout}>Sign out</button></div>
      <div className="owner-content">
        <label>My restaurants <select value={owner.id} onChange={e=>load(session,e.target.value)}>{restaurants.map(r=><option key={r.id} value={r.id}>{r.restaurant_name}</option>)}</select></label>
        <p>Public menu link: <a href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a></p>
        {creating&&<form className="owner-item-form" onSubmit={createRestaurant}><h3>Add another business</h3><select required value={businessType} onChange={e=>setBusinessType(e.target.value)}><option value="restaurant">Restaurant</option><option value="hotel">Hotel</option><option value="pension">Penisiyon / Guesthouse</option><option value="cafe">Café</option><option value="cafeteria">Cafeteria</option><option value="food_drink_shop">Food &amp; Drinks Shop</option><option value="other">Other</option></select><input required value={restaurantName} onChange={e=>setRestaurantName(e.target.value)} placeholder="Restaurant name"/><input value={restaurantSlug} onChange={e=>setRestaurantSlug(e.target.value)} placeholder="Website name (optional)"/><input value={restaurantPhone} onChange={e=>setRestaurantPhone(e.target.value)} placeholder="Phone (optional)"/><input value={restaurantAddress} onChange={e=>setRestaurantAddress(e.target.value)} placeholder="Address (optional)"/><button className="confirm-button" disabled={busy}>{busy?'Registering…':'Register business'}</button></form>}
        {tab==='rooms'?<><h3>Room management</h3><form className="owner-item-form" onSubmit={saveRoom}><input required value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="Room name or number"/><select value={roomType} onChange={e=>setRoomType(e.target.value)}><option>Standard</option><option>Single</option><option>Double</option><option>Twin</option><option>Deluxe</option><option>Suite</option><option>Family</option></select><input required type="number" min="0" step="0.01" value={roomRate} onChange={e=>setRoomRate(e.target.value)} placeholder="Nightly rate (ETB)"/><input required type="number" min="1" max="30" value={roomCapacity} onChange={e=>setRoomCapacity(e.target.value)} placeholder="Guest capacity"/><input value={roomDescription} onChange={e=>setRoomDescription(e.target.value)} placeholder="Room description (optional)"/><button className="confirm-button" disabled={busy}>{busy?'Saving…':'Add room'}</button></form><div className="owner-menu-list">{rooms.map(room=><article key={room.id}><div><b>{room.room_name} · {room.room_type}</b><span>{Number(room.nightly_rate).toLocaleString()} ETB / night · Capacity {room.capacity}</span></div><span>{room.is_active?'Active':'Inactive'}</span></article>)}</div></>:tab==='bookings'?<><h3>Room bookings</h3>{bookings.length===0?<p>No bookings yet.</p>:bookings.map(b=><article className="owner-order" key={b.id}><div><b>{b.guest_name} · {b.guest_phone}</b><span>{b.check_in} → {b.check_out} · {b.guests} guest(s)</span><small>{b.notes||''}</small></div><select value={b.status} onChange={e=>changeBookingStatus(b.id,e.target.value)}><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="checked_in">Checked in</option><option value="checked_out">Checked out</option><option value="cancelled">Cancelled</option></select></article>)}</>:tab==='orders'?<><h3>Recent orders</h3>{orders.length===0?<p>No orders yet.</p>:orders.map(o=><article className="owner-order" key={o.id}><div><b>Order #{o.order_number}</b><span>{o.customer_name||'Guest'} · {Number(o.total_amount).toLocaleString()} ETB</span><small>{new Date(o.created_at).toLocaleString()}</small></div><select value={o.status} onChange={e=>changeStatus(o.id,e.target.value)}><option value="new">New</option><option value="preparing">Preparing</option><option value="ready">Ready</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></article>)}</>:
        <><h3>{editing?'Edit menu item':'Add menu item'}</h3><form className="owner-item-form" onSubmit={saveItem}><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Food name (English)"/><input required type="number" min="0.01" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} placeholder="Price in ETB"/><input value={image} onChange={e=>setImage(e.target.value)} placeholder="Image URL (optional)"/><label className="photo-label">Or upload food photo <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label><label><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Available</label>{owner.business_type==='food_drink_shop'&&<><label><input type="checkbox" checked={trackStock} onChange={e=>setTrackStock(e.target.checked)}/> Track stock</label>{trackStock&&<><input required type="number" min="0" step="1" value={stockQuantity} onChange={e=>setStockQuantity(e.target.value)} placeholder="Stock quantity"/><input value={unitLabel} onChange={e=>setUnitLabel(e.target.value)} placeholder="Unit (e.g. bottle, kg, pack)"/></>}</>}<button className="confirm-button" disabled={busy}>{busy?'Saving…':editing?'Update food':'Add food'}</button>{editing&&<button type="button" onClick={resetForm}>Cancel edit</button>}</form><div className="owner-menu-list">{items.map(x=><article key={x.id}><div><b>{x.name_en}</b><span>{Number(x.price).toLocaleString()} ETB · {x.is_available?'Available':'Unavailable'}{owner.business_type==='food_drink_shop'&&x.track_stock?' · Stock: '+x.stock_quantity+' '+(x.unit_label||'item'):''}</span></div><button onClick={()=>{setEditing(x.id);setName(x.name_en);setPrice(String(x.price));setImage(x.image_url||'');setAvailable(x.is_available);setTrackStock(Boolean(x.track_stock));setStockQuantity(String(x.stock_quantity??0));setUnitLabel(x.unit_label||'item');setPhoto(null)}}>Edit</button><button onClick={()=>deleteItem(x.id)}>Delete</button></article>)}</div></>}
      </div>
    </>}
    {error&&<p className="owner-error">{error}</p>}{message&&<p className="order-notice">{message}</p>}
  </section></div>
}
