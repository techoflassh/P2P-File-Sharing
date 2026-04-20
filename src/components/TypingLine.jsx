import { useEffect, useState } from 'react'

export default function TypingLine({ text, speed = 20, className = '' }) {
  const [shown, setShown] = useState('')

  useEffect(() => {
    let isMounted = true
    setShown('')
    let i = 0
    const tick = () => {
      if (!isMounted) return
      if (i <= text.length) {
        setShown(text.slice(0, i))
        i += 1
        setTimeout(tick, speed)
      }
    }
    tick()
    return () => { isMounted = false }
  }, [text, speed])

  return (
    <div className={`text-green-400 font-mono text-sm leading-relaxed ${className}`}>
      {shown}
      <span className="inline-block w-2 bg-green-400 animate-pulse ml-1" />
    </div>
  )
}


