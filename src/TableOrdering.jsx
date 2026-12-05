import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'

const money = value => `${Number(value || 0).toFixed(2)} ETB`

export default function TableOrdering({ user, vendorId, vendorStatus }) {
  const [tables, setTables] = useState([])
  const [tableName, setTableName] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const [tableCode, setTableCode] = useState(() => new URLSearchParams(window.location.search).get('table') || '')
  const [tableInfo, setTableInfo] = useState(null)
  const [cart, setCart] = useState([])
  const [guestName, setGuestName] = useState('')
  const [notes, setNotes] = useState('')
  const [placed, setPlaced] = useState(null)
  const [busy, setBusy] = useState(false)

  const tableUrl = useMemo(() => tableCode ? `${window.location.origin}/?table=${encodeURIComponent(tableCode)}` : '', [tableCode])

  async function loadTables() {
    if (!vendorId) return
    setLoading(true)
    const { data, error } = await supabase.from('restaurant_tables')
      .select('id,table_name,table_code,is_active,created_at')
      .eq('vendor_id', vendorId).order('created_at', { ascending: true })
    if (error) setNotice(error.message)
    else setTables(data || [])
    setLoading(false)
  }

  useEffect(() => { loadTables() }, [vendorId])

  useEffect(() => {
    if (!tableCode) return
    let active = true
    supabase.rpc('get_table_menu', { p_table_code: tableCode }).then(({ data, error }) => {
      if (!active) return
      if (error) setNotice('QR code kana sirrii miti ykn hojii irra hin jiru.')
      else setTableInfo(data)
    })
    return () => { active = false }
  }, [tableCode])

  async function createTable(event) {
    event.preventDefault()
    if (!vendorId || !tableName.trim()) return
    setBusy(true)
    const { error } = await supabase.from('restaurant_tables')
      .insert({ vendor_id: vendorId, table_name: tableName.trim() })
    if (error) setNotice('Table uumuu hin dandeenye: ' + error.message)
    else { setTableName(''); setNotice('Table haaraan uumameera. QR isaa maxxansi.'); await loadTables() }
    setBusy(false)
  }

  async function toggleTable(table) {
    const { error } = await supabase.from('restaurant_tables')
      .update({ is_active: !table.is_active }).eq('id', table.id).eq('vendor_id', vendorId)
    if (error) setNotice(error.message)
    else await loadTables()
  }

  async function submitTableOrder() {
    if (!cart.length || !tableCode) return
    setBusy(true)
    const { data, error } = await supabase.rpc('place_table_order', {
      p_table_code: tableCode,
      p_customer_name: guestName.trim() || null,
      p_items: cart.map(item => ({ menu_item_id: item.id, quantity: item.quantity })),
      p_notes: notes.trim()
    })
    if (error) setNotice('Ajaja erguu hin dandeenye: ' + error.message)
    else { setPlaced(data); setCart([]); setNotice('Ajajni kee gara mana nyaataa ergameera. Kaffaltiin nyaata erga fudhattee booda.') }
    setBusy(false)
  }

  if (tableCode) {
    return <section className="table-order-screen">
      <div className="table-order-card">
        <span className="eyebrow">MILKI SMART RESTAURANT</span>
        {tableInfo ? <>
          <h2>{tableInfo.vendor_name}</h2>
          <p>📍 {tableInfo.table_name} · Menu nyaataa ilaali, filadhu, ajaji.</p>
          {placed ? <div className="table-success">
            <h3>✓ Ajajni kee ergameera!</h3>
            <p>Ajaja: {placed.order_id?.slice(0, 8)}</p>
            <p>Waliigala: {money(placed.subtotal)}</p>
            <strong>Kaffaltii: Erga nyaata fudhattee booda.</strong>
            <button onClick={() => { setPlaced(null); setNotice('Ajaja biraa filachuu dandeessa.') }}>Ajaja biraa</button>
          </div> : <>
            <label>Maqaa kee (dirqama miti)</label>
            <input value={guestName} onChange={e => setGuestName(e.target.value)} placeholder="Maqaa kee" />
            <div className="table-menu-list">
              {(tableInfo.menu || []).map(item => {
                const inCart = cart.find(row => row.id === item.id)
                return <article key={item.id} className="table-menu-item">
                  {item.image_url && <img src={item.image_url} alt={item.name} />}
                  <div><b>{item.name}</b><p>{item.description}</p><strong>{money(item.price)}</strong></div>
                  <button onClick={() => setCart(old => inCart
                    ? old.map(row => row.id === item.id ? { ...row, quantity: row.quantity + 1 } : row)
                    : [...old, { ...item, quantity: 1 }])}>+ Dabali</button>
                </article>
              })}
            </div>
            {cart.map(item => <p key={item.id}>{item.name} × {item.quantity} — {money(item.price * item.quantity)}</p>)}
            <label>Yaada addaa (dirqama miti)</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Fakkeenya: sukkaara xiqqoo" />
            <h3>Waliigala: {money(cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}</h3>
            <button className="primary-button" disabled={!cart.length || busy} onClick={submitTableOrder}>
              {busy ? 'Ergaa jira...' : 'Ajaja gara Kitchen ergi'}
            </button>
          </>}
        </> : <><h2>Menu fe'aa jira...</h2>{notice && <p>{notice}</p>}</>}
        {notice && <p role="status">{notice}</p>}
      </div>
    </section>
  }

  if (!user || !vendorId || vendorStatus !== 'Raggaasifame') return null

  return <section className="table-manager">
    <h3>📱 QR Table Ordering</h3>
    <p>Table maqaa isaa galchi. MILKI QR code fi link addaa siif uuma.</p>
    <form onSubmit={createTable} className="table-create-form">
      <input value={tableName} onChange={e => setTableName(e.target.value)} placeholder="Fakkeenya: Table 1" required />
      <button className="primary-button" disabled={busy}>+ Table uumi</button>
    </form>
    {loading && <p>Tables fe'aa jira...</p>}
    {tables.map(table => {
      const url = `${window.location.origin}/?table=${encodeURIComponent(table.table_code)}`
      return <article className="table-manager-item" key={table.id}>
        <div><b>{table.table_name}</b><p>{table.is_active ? 'Hojii irra jira' : 'Cufame'}</p>
          <a href={url} target="_blank" rel="noreferrer">Menu QR link bani</a>
        </div>
        <img alt={`QR code ${table.table_name}`} src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(url)}`} />
        <button type="button" onClick={() => navigator.clipboard.writeText(url)}>Link copy</button>
        <button type="button" onClick={() => toggleTable(table)}>{table.is_active ? 'Cufi' : 'Bani'}</button>
      </article>
    })}
    {notice && <p role="status">{notice}</p>}
  </section>
}
