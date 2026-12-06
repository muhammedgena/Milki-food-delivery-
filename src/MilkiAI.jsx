import { useRef, useState } from 'react'

const copy = {
  en: {
    title: 'Ask Milki AI', subtitle: 'Tell Milki what you feel like eating. It checks the real menu and prices.',
    placeholder: 'e.g. I want shiro and injera under 200 ETB...',
    send: 'Send', listen: '🎙️ Speak', add: 'Review & add to cart', working: 'Thinking...',
    added: 'Items added to your cart. Review your cart before ordering.',
    welcome: 'Hello! What would you like to eat today?',
    unavailable: 'Voice input is not supported in this browser. You can type your request.',
    empty: 'No matching menu items were selected.'
  },
  om: {
    title: 'Milki AI gaafadhu', subtitle: 'Nyaata barbaaddu himi. Menu fi gatii dhugaa ilaalee si gargaara.',
    placeholder: 'Fakkeenya: Shiroo fi buddeena qarshii 200 gadi...',
    send: 'Ergi', listen: '🎙️ Dubbadhu', add: 'Mirkaneessi; cart keessa galchi', working: 'Yaadaa jira...',
    added: 'Nyaanni cart keessa galeera. Ajaja kee dura cart ilaali.',
    welcome: 'Akkam! Har’a nyaata akkamii barbaadda?',
    unavailable: 'Sagalee galchuun browser kana irratti hin deeggaramu. Barreessuu dandeessa.',
    empty: 'Nyaanni filatame hin jiru.'
  },
  am: {
    title: 'Milki AI ይጠይቁ', subtitle: 'የሚፈልጉትን ምግብ ይንገሩት። ትክክለኛውን ምናሌና ዋጋ ይመለከታል።',
    placeholder: 'ምሳሌ፡ ከ200 ብር በታች ሽሮና እንጀራ...',
    send: 'ላክ', listen: '🎙️ ተናገር', add: 'አረጋግጥና ወደ ጋሪ ጨምር', working: 'እያሰበ ነው...',
    added: 'ምግቦቹ ወደ ጋሪ ተጨምረዋል። ከማዘዝዎ በፊት ጋሪዎን ይመልከቱ።',
    welcome: 'ሰላም! ዛሬ ምን መብላት ይፈልጋሉ?',
    unavailable: 'በዚህ አሳሽ የድምፅ ግቤት አይደገፍም። መጻፍ ይችላሉ።',
    empty: 'የተመረጠ ምግብ የለም።'
  }
}

export default function MilkiAI({ language = 'en', items = [], onAddItems }) {
  const t = copy[language] || copy.en
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [suggested, setSuggested] = useState([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const inputRef = useRef(null)

  async function sendMessage(event) {
    event?.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    const history = messages.slice(-12).map(message => ({
      role: message.role,
      content: message.content
    }))
    setMessages(current => [...current, { role: 'user', content: text }])
    setInput('')
    setSuggested([])
    setNotice('')
    setBusy(true)
    try {
      const response = await fetch('/api/milki-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, history, language })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'AI request failed')
      setMessages(current => [...current, { role: 'assistant', content: result.reply || t.welcome }])
      setSuggested(Array.isArray(result.items) ? result.items : [])
    } catch (error) {
      setMessages(current => [...current, {
        role: 'assistant',
        content: error.message || 'Milki AI is unavailable. Please try again.'
      }])
    } finally {
      setBusy(false)
    }
  }

  function startVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setNotice(t.unavailable)
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = language === 'am' ? 'am-ET' : language === 'om' ? 'om-ET' : 'en-US'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onresult = event => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      setInput(transcript)
      inputRef.current?.focus()
    }
    recognition.onerror = () => setNotice(t.unavailable)
    recognition.start()
  }

  function addSuggested() {
    const chosen = suggested.map(row => {
      const existing = items.find(item => item.id === row.menu_item_id)
      return {
        ...(existing || {}),
        id: row.menu_item_id,
        vendor_id: row.vendor_id,
        vendor: row.vendor,
        food: row.name,
        price: Number(row.price),
        quantity: row.quantity
      }
    }).filter(item => item.id && Number.isFinite(item.price))
    if (!chosen.length) {
      setNotice(t.empty)
      return
    }
    onAddItems?.(chosen)
    setSuggested([])
    setNotice(t.added)
  }

  return (
    <section className="milki-ai-panel" id="milki-ai" aria-label={t.title}>
      <div className="milki-ai-heading">
        <div className="milki-ai-icon" aria-hidden="true">✨</div>
        <div><h2>{t.title}</h2><p>{t.subtitle}</p></div>
      </div>
      <div className="milki-ai-messages" aria-live="polite">
        {messages.length === 0 && <div className="milki-ai-message assistant">{t.welcome}</div>}
        {messages.map((message, index) => (
          <div className={'milki-ai-message ' + message.role} key={index}>{message.content}</div>
        ))}
        {busy && <div className="milki-ai-message assistant">{t.working}</div>}
      </div>
      {suggested.length > 0 && (
        <div className="milki-ai-suggestions">
          {suggested.map(row => (
            <div className="milki-ai-suggestion" key={row.menu_item_id}>
              <span><b>{row.name}</b><small>{row.vendor}</small></span>
              <strong>{Number(row.price).toLocaleString()} ETB × {row.quantity}</strong>
            </div>
          ))}
          <button type="button" className="primary-button" onClick={addSuggested}>{t.add}</button>
        </div>
      )}
      <form className="milki-ai-form" onSubmit={sendMessage}>
        <input ref={inputRef} value={input} onChange={event => setInput(event.target.value)}
          placeholder={t.placeholder} maxLength={1200} disabled={busy} />
        <button type="button" onClick={startVoiceInput} disabled={busy} aria-label={t.listen}>{t.listen}</button>
        <button className="primary-button" type="submit" disabled={busy || !input.trim()}>{t.send}</button>
      </form>
      {notice && <p className="milki-ai-notice" role="status">{notice}</p>}
      <small className="milki-ai-footnote">AI uses available menu and listed prices only. It never places an order or takes payment without your confirmation.</small>
    </section>
  )
}
