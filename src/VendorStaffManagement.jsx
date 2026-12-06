import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

const roleNames = {
  manager: 'Manager',
  cashier: 'Cashier',
  kitchen: 'Kitchen',
  waiter: 'Waiter',
  delivery: 'Delivery'
}

export default function VendorStaffManagement({ user, vendorId, vendorStatus }) {
  const [staff, setStaff] = useState([])
  const [membership, setMembership] = useState(null)
  const [orders, setOrders] = useState([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('cashier')
  const [inviteCode, setInviteCode] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const isOwner = Boolean(user && vendorId && vendorStatus === 'Raggaasifame')

  async function loadStaff() {
    if (!isOwner) return
    const { data, error } = await supabase.from('vendor_staff')
      .select('id,invited_email,role,status,invite_code,created_at')
      .eq('vendor_id', vendorId).order('created_at', { ascending: false })
    if (error) setNotice('Staff galmee fe’uun hin milkoofne.')
    else setStaff(data || [])
  }

  async function loadMembership() {
    if (!user || isOwner) return
    const { data, error } = await supabase.from('vendor_staff')
      .select('id,vendor_id,role,status')
      .eq('user_id', user.id).eq('status', 'active').maybeSingle()
    if (error) return
    setMembership(data || null)
  }

  async function loadStaffOrders() {
    if (!membership) return
    let query = supabase.from('orders')
      .select('id,customer_name,customer_phone,city,delivery_address,status,subtotal,order_type,payment_status,payment_method,created_at')
      .eq('vendor_id', membership.vendor_id)
    if (membership.role === 'delivery') query = query.neq('order_type', 'dine_in')
    const { data, error } = await query.order('created_at', { ascending: false }).limit(50)
    if (error) setNotice('Ajajoota argachuu hin dandeenye.')
    else setOrders(data || [])
  }

  useEffect(() => { loadStaff(); }, [vendorId, isOwner])
  useEffect(() => { loadMembership(); }, [user?.id, isOwner])
  useEffect(() => { loadStaffOrders(); }, [membership?.vendor_id])

  async function createInvite(event) {
    event.preventDefault()
    if (!email.trim() || !isOwner) return
    setBusy(true)
    const { data, error } = await supabase.from('vendor_staff').insert({
      vendor_id: vendorId,
      invited_email: email.trim().toLowerCase(),
      role,
      invited_by: user.id
    }).select('id,invited_email,role,status,invite_code,created_at').single()
    if (error) setNotice('Affeerraa uumuu hin dandeenye: ' + error.message)
    else {
      setStaff(current => [data, ...current])
      setEmail('')
      setNotice('Affeerraan uumameera. Koodii kana hojjetaa waliin qoodi; inni email walfakkaatuun seenee fudhata.')
    }
    setBusy(false)
  }

  async function revokeInvite(row) {
    const { error } = await supabase.from('vendor_staff').update({ status: 'revoked' }).eq('id', row.id).eq('vendor_id', vendorId)
    if (error) setNotice('Affeerraa cufuun hin milkoofne.')
    else { setNotice('Mirgi hojjetaa haqameera.'); await loadStaff() }
  }

  async function acceptInvite(event) {
    event.preventDefault()
    setBusy(true)
    const { data, error } = await supabase.rpc('accept_vendor_staff_invite', { p_invite_code: inviteCode.trim() })
    if (error) setNotice('Affeerraa fudhachuu hin dandeenye: ' + error.message)
    else {
      setNotice('Affeerraa fudhatteetta. Role kee: ' + roleNames[data.role])
      setMembership({ vendor_id: data.vendor_id, role: data.role, status: 'active' })
      setInviteCode('')
    }
    setBusy(false)
  }

  async function runStaffAction(order, action, paymentMethod) {
    const { error } = await supabase.rpc('update_vendor_order_as_staff', {
      p_order_id: order.id,
      p_action: action,
      p_payment_method: paymentMethod || null
    })
    if (error) setNotice('Hojii kana raawwachuu hin dandeenye: ' + error.message)
    else { setNotice('Ajajni haaromfameera.'); await loadStaffOrders() }
  }

  if (!user) return null

  return <>
    {!membership && !isOwner && (
      <section className="staff-access-panel">
        <h3>👥 Staff Account / Affeerraa</h3>
        <form onSubmit={acceptInvite}>
          <label>Koodii affeerraa galchi</label>
          <input value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="UUID invitation code" required />
          <button className="primary-button" disabled={busy}>Affeerraa fudhadhu</button>
        </form>
      </section>
    )}
    {isOwner && (
      <section className="staff-access-panel">
        <h3>👥 Hojjettoota Mana Nyaataa</h3>
        <p>Email hojjetaa galchi; role isaa filadhu. Hojjetaan account isaa uumee koodii affeerraa kanaan seena.</p>
        <form onSubmit={createInvite} className="staff-invite-form">
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email hojjetaa" required />
          <select value={role} onChange={e => setRole(e.target.value)}>
            {Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button className="primary-button" disabled={busy}>+ Staff affeeri</button>
        </form>
        {staff.map(row => <article className="staff-row" key={row.id}>
          <div><b>{row.invited_email}</b><p>{roleNames[row.role]} · {row.status}</p>
            {row.status === 'pending' && <code>{row.invite_code}</code>}
          </div>
          {row.status !== 'revoked' && <button type="button" onClick={() => revokeInvite(row)}>Cufi / Haqi</button>}
        </article>)}
      </section>
    )}
    {membership && (
      <section className="staff-access-panel">
        <h3>👋 Staff Dashboard — {roleNames[membership.role]}</h3>
        <button type="button" onClick={loadStaffOrders}>Ajajoota haaromsi</button>
        {orders.map(order => <article className="staff-row" key={order.id}>
          <div><b>#{order.id.slice(0, 8)} · {order.customer_name}</b>
            <p>{order.order_type === 'dine_in' ? 'Dine-in' : 'Delivery'} · {order.status} · {Number(order.subtotal).toFixed(2)} ETB</p>
            {membership.role === 'delivery' && <p>{order.city} · {order.delivery_address} · {order.customer_phone}</p>}

            <p>Kaffaltii: {order.payment_status}</p>
          </div>
          <div className="staff-order-actions">
            {['manager','kitchen','waiter'].includes(membership.role) && <>
              {['accepted','preparing','ready'].map(action => <button type="button" key={action} onClick={() => runStaffAction(order, action)} disabled={order.status === action}>{action}</button>)}
            </>}
            {['manager','delivery'].includes(membership.role) && (
              <div className="staff-order-actions">
                {['on_the_way','delivered'].map(action => <button type="button" key={action} onClick={() => runStaffAction(order, action)} disabled={order.status === action}>{action === 'on_the_way' ? 'On the way' : 'Delivered'}</button>)}
              </div>
            )}
            {['manager','cashier'].includes(membership.role) && order.status === 'delivered' && order.payment_status === 'unpaid' && (
              <select defaultValue="" onChange={e => e.target.value && runStaffAction(order, 'paid', e.target.value)}>
                <option value="" disabled>Kaffaltii galmeessi</option>
                <option value="cash">Cash</option><option value="telebirr">Telebirr</option><option value="cbe_birr">CBE Birr</option><option value="bank_transfer">Bank transfer</option>
              </select>
            )}
          </div>
        </article>)}
      </section>
    )}
    {notice && <p className="notice" role="status">{notice}</p>}
  </>
}
