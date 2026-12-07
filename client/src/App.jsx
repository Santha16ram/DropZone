import { useCallback, useEffect, useState } from 'react'
import './App.css'

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '')

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    ...options,
  })
  const data = response.status === 204 ? {} : await response.json()
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.')
  return data
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let size = bytes / 1024
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unit]}`
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function Brand({ compact = false }) {
  return (
    <a className={`brand${compact ? ' brand-compact' : ''}`} href="/" aria-label="DropZone home">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M16 4v16m0 0 6-6m-6 6-6-6M6 22v4h20v-4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>dropzone<span className="brand-period">.</span></span>
    </a>
  )
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('register')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { user } = await request(`/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      onAuthenticated(user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-header"><Brand /><span className="quiet-note">A little more room to share.</span></header>
      <section className="auth-layout">
        <div className="auth-story">
          <span className="eyebrow"><span className="eyebrow-dot" /> FILES, ON THEIR WAY</span>
          <h1>Send the big stuff.<br /><span>Let it go later.</span></h1>
          <p>Drop in a file, get a link, and share it with anyone. No account needed on the other end.</p>
          <div className="story-foot">
            <div className="avatar-stack" aria-hidden="true"><span>J</span><span>M</span><span>A</span><span>+</span></div>
            <span>Just a link away, on any device.</span>
          </div>
          <div className="decorative-card" aria-hidden="true">
            <div className="decorative-file"><span className="file-icon image-icon">IMG</span><span className="decorative-file-name">weekend-away.zip<small>248 MB · just now</small></span><span className="decorative-check">✓</span></div>
            <div className="decorative-progress"><span /></div>
            <div className="decorative-link"><span>dropzone.app/s/...</span><span>↗</span></div>
          </div>
        </div>
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card-heading">
            <span className="auth-kicker">{mode === 'register' ? 'GET STARTED' : 'WELCOME BACK'}</span>
            <h2 id="auth-title">{mode === 'register' ? 'Your corner of DropZone.' : 'Good to have you back.'}</h2>
            <p>{mode === 'register' ? 'Make an account to start sharing.' : 'Sign in to pick up where you left off.'}</p>
          </div>
          <form onSubmit={handleSubmit} className="stack-form">
            <label htmlFor="account-email">Email address</label>
            <input id="account-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
            <div className="label-row"><label htmlFor="account-password">Password</label>{mode === 'register' && <span>8+ characters</span>}</div>
            <input id="account-password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={72} />
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'One moment…' : mode === 'register' ? 'Create your account' : 'Sign in'}<span aria-hidden="true">→</span></button>
          </form>
          <p className="auth-switch">{mode === 'register' ? 'Already have a spot here?' : 'New to DropZone?'}{' '}
            <button type="button" onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError('') }}>
              {mode === 'register' ? 'Sign in' : 'Create an account'}
            </button>
          </p>
          <p className="auth-privacy"><span aria-hidden="true">♢</span> Your password is securely hashed. Always.</p>
        </section>
      </section>
      <footer className="page-footer"><span>© {new Date().getFullYear()} DropZone</span><span>Made for files that have somewhere to be.</span></footer>
    </main>
  )
}

function SharePage({ token }) {
  const [share, setShare] = useState(null)
  const [error, setError] = useState(() => {
    const reason = new URLSearchParams(window.location.search).get('error')
    if (reason === 'incorrect-password') return 'Incorrect share password.'
    if (reason === 'unavailable') return 'This share link is unavailable or has expired.'
    return ''
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    request(`/public/${token}`)
      .then(({ share: result }) => { if (active) setShare(result) })
      .catch((requestError) => { if (active) setError(requestError.message) })
    return () => { active = false }
  }, [token])

  function handleDownload() {
    setError('')
    setBusy(true)
  }

  return (
    <main className="share-page">
      <header className="share-header"><Brand /><a className="share-header-link" href="/">Share a file of your own <span aria-hidden="true">↗</span></a></header>
      <section className="share-card">
        <span className="share-lock-icon" aria-hidden="true">
          {share?.passwordProtected ? '⌑' : <svg viewBox="0 0 32 32" fill="none"><path d="M16 4v17m0 0 6-6m-6 6-6-6M6 22v4h20v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        </span>
        {share ? (
          <>
            <span className="eyebrow share-eyebrow"><span className="eyebrow-dot" /> A FILE WAS SHARED WITH YOU</span>
            <h1>Your download<br />is ready.</h1>
            <div className="shared-file">
              <span className="file-icon">FILE</span>
              <span className="shared-file-copy"><strong>{share.filename}</strong><small>{formatSize(share.size)} <span>·</span> Expires {formatDate(share.expiresAt)}</small></span>
            </div>
            <form onSubmit={handleDownload} className="download-form" action={`${API_URL}/public/${token}/download`} method="post">
              {share.passwordProtected && (
                <>
                  <label htmlFor="share-password">This file is password protected</label>
                  <input id="share-password" name="password" type="password" placeholder="Enter the password" required autoComplete="off" />
                </>
              )}
              {!share.passwordProtected && <input type="hidden" name="password" value="" />}
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary download-button" disabled={busy}><span>{busy ? 'Preparing download…' : 'Download file'}</span><span aria-hidden="true">↓</span></button>
            </form>
            <p className="share-expiry">This link has a limited shelf life. Grab it while it&apos;s here.</p>
          </>
        ) : error ? (
          <div className="share-unavailable"><span className="eyebrow">LINK UNAVAILABLE</span><h1>This link has<br />moved on.</h1><p>{error}</p><a className="button button-primary" href="/">Go to DropZone <span aria-hidden="true">→</span></a></div>
        ) : (
          <div className="share-unavailable"><span className="eyebrow">JUST A MOMENT</span><h1>Getting things<br />ready…</h1></div>
        )}
      </section>
      <footer className="page-footer"><span>© {new Date().getFullYear()} DropZone</span><span>Temporary by design. Easy by nature.</span></footer>
    </main>
  )
}

function ShareRow({ share, onDelete }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const link = `${window.location.origin}/s/${share.token}`

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setError('')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Clipboard access is unavailable in this browser.')
    }
  }

  async function deleteShare() {
    setBusy(true)
    setError('')
    try {
      await onDelete(share._id)
    } catch (deleteError) {
      setError(deleteError.message)
      setBusy(false)
    }
  }

  const remaining = share.downloadLimit == null ? 'Unlimited downloads' : `${Math.max(share.downloadLimit - share.downloadCount, 0)} of ${share.downloadLimit} downloads left`

  return (
    <article className="share-row">
      <span className="file-icon row-file-icon">FILE</span>
      <div className="share-row-main">
        <strong className="share-row-name" title={share.filename}>{share.filename}</strong>
        <span className="share-row-meta">{formatSize(share.size)} <span>·</span> Expires {formatDate(share.expiresAt)}</span>
        <span className="share-row-meta">{remaining}{share.passwordProtected ? ' · Password protected' : ''}</span>
        {error && <span className="inline-error" role="alert">{error}</span>}
      </div>
      <div className="share-row-actions">
        <button className="button button-copy" type="button" onClick={copyLink}><span aria-hidden="true">{copied ? '✓' : '↗'}</span>{copied ? 'Copied' : 'Copy link'}</button>
        <button className="icon-button" type="button" onClick={deleteShare} disabled={busy} aria-label={`Delete ${share.filename}`} title="Delete share">×</button>
      </div>
    </article>
  )
}

function Dashboard({ user, onLogout }) {
  const [shares, setShares] = useState([])
  const [loadingShares, setLoadingShares] = useState(true)
  const [selectedFile, setSelectedFile] = useState(null)
  const [expiresInHours, setExpiresInHours] = useState('24')
  const [downloadLimit, setDownloadLimit] = useState('unlimited')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadPercent, setUploadPercent] = useState(0)

  const loadShares = useCallback(async () => {
    const { shares: results } = await request('/shares')
    return results
  }, [])

  useEffect(() => {
    let active = true
    loadShares()
      .then((results) => { if (active) setShares(results) })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoadingShares(false) })
    return () => { active = false }
  }, [loadShares])

  function uploadFile(event) {
    event.preventDefault()
    if (!selectedFile) {
      setError('Choose a file to upload.')
      return
    }
    setError('')
    setUploading(true)
    setUploadPercent(0)
    const data = new FormData()
    data.append('file', selectedFile)
    data.append('expiresInHours', expiresInHours)
    data.append('downloadLimit', downloadLimit)
    data.append('password', password)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_URL}/shares`)
    xhr.withCredentials = true
    xhr.upload.onprogress = (progress) => {
      if (progress.lengthComputable) setUploadPercent(Math.round((progress.loaded / progress.total) * 100))
    }
    xhr.onload = async () => {
      let result
      try {
        result = JSON.parse(xhr.responseText)
      } catch {
        result = { error: 'The server returned an invalid response.' }
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        setError(result.error || 'Upload failed. Please try again.')
        setUploading(false)
        return
      }
      setSelectedFile(null)
      setPassword('')
      const fileInput = document.getElementById('upload-file')
      if (fileInput) fileInput.value = ''
      try {
        setShares(await loadShares())
      } catch (requestError) {
        setError(requestError.message)
      } finally {
        setUploading(false)
      }
    }
    xhr.onerror = () => {
      setError('The upload could not reach the server. Check your connection and try again.')
      setUploading(false)
    }
    xhr.send(data)
  }

  async function deleteShare(id) {
    await request(`/shares/${id}`, { method: 'DELETE' })
    setShares((current) => current.filter((share) => share._id !== id))
  }

  async function logout() {
    try {
      await request('/auth/logout', { method: 'POST' })
      onLogout()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <div className="account-menu"><span className="account-avatar">{user.email.slice(0, 1).toUpperCase()}</span><span className="account-email">{user.email}</span><button type="button" onClick={logout}>Sign out</button></div>
      </header>
      <section className="dashboard-content">
        <div className="dashboard-welcome"><div><span className="eyebrow"><span className="eyebrow-dot" /> YOUR DROPZONE</span><h1>Good things,<br /><span>on their way.</span></h1><p>Share a file. It&apos;ll be right where you left it.</p></div><div className="welcome-sticker" aria-hidden="true"><span>↗</span><small>PASS IT<br />ALONG</small></div></div>
        <form className="upload-card" onSubmit={uploadFile}>
          <div className="upload-intro"><span className="section-index">01</span><div><h2>Start with a drop.</h2><p>It only takes one file to get moving.</p></div></div>
          <label className={`drop-zone${selectedFile ? ' has-file' : ''}`} htmlFor="upload-file">
            <input id="upload-file" type="file" onChange={(event) => { setSelectedFile(event.target.files?.[0] || null); setError('') }} disabled={uploading} />
            <span className="drop-icon" aria-hidden="true">↑</span>
            <span className="drop-copy">{selectedFile ? <><strong>{selectedFile.name}</strong><small>{formatSize(selectedFile.size)} · Click to pick a different file</small></> : <><strong>Pick a file to share</strong><small>Anything goes, up to 100 MB</small></>}</span>
            <span className="button button-browse">Browse files</span>
          </label>
          {uploading && <div className="upload-progress" aria-live="polite"><div className="progress-label"><span>Uploading your file</span><span>{uploadPercent}%</span></div><div className="progress-track"><span style={{ width: `${uploadPercent}%` }} /></div></div>}
          <div className="upload-options">
            <div className="option-field"><label htmlFor="expiry">Link expires in</label><select id="expiry" value={expiresInHours} onChange={(event) => setExpiresInHours(event.target.value)} disabled={uploading}><option value="1">1 hour</option><option value="24">1 day</option><option value="168">7 days</option><option value="720">30 days</option></select></div>
            <div className="option-field"><label htmlFor="download-limit">Download limit</label><select id="download-limit" value={downloadLimit} onChange={(event) => setDownloadLimit(event.target.value)} disabled={uploading}><option value="unlimited">Unlimited</option><option value="1">1 download</option><option value="5">5 downloads</option><option value="10">10 downloads</option><option value="25">25 downloads</option><option value="100">100 downloads</option></select></div>
            <div className="option-field password-field"><label htmlFor="file-password">Password <span>(optional)</span></label><input id="file-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Add a password" minLength={8} maxLength={72} autoComplete="new-password" disabled={uploading} /></div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="upload-footer"><span><span className="privacy-dot" /> Your files are stored privately.</span><button className="button button-primary" disabled={uploading || !selectedFile}>{uploading ? 'Uploading…' : 'Create a share link'}<span aria-hidden="true">→</span></button></div>
        </form>
        <section className="shares-section">
          <div className="shares-heading"><div><span className="section-index">02</span><h2>Out in the world</h2></div><span className="shares-count">{shares.length} {shares.length === 1 ? 'link' : 'links'}</span></div>
          {loadingShares ? <div className="empty-shares">Gathering your links…</div> : shares.length ? <div className="share-list">{shares.map((share) => <ShareRow key={share._id} share={share} onDelete={deleteShare} />)}</div> : <div className="empty-shares"><span className="empty-icon" aria-hidden="true">↗</span><strong>Nothing out there just yet.</strong><p>Your share links will find a home here.</p></div>}
        </section>
      </section>
      <footer className="dashboard-footer"><Brand compact /><span>Everything has its place. Files, too.</span><span>Temporary by design.</span></footer>
    </main>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const path = window.location.pathname
  const shareToken = path.match(/^\/s\/([^/]+)\/?$/)?.[1] || null
  const [checkingSession, setCheckingSession] = useState(() => !shareToken)

  useEffect(() => {
    if (shareToken) return undefined
    let active = true
    request('/auth/me')
      .then(({ user: currentUser }) => { if (active) setUser(currentUser) })
      .catch((error) => {
        if (error.message !== 'Please sign in to continue.' && error.message !== 'Your session has expired. Please sign in again.') {
          console.error(error)
        }
      })
      .finally(() => { if (active) setCheckingSession(false) })
    return () => { active = false }
  }, [shareToken])

  if (shareToken) return <SharePage token={shareToken} />
  if (checkingSession) return <main className="loading-screen"><Brand /><span>Getting your DropZone ready…</span></main>
  if (!user) return <AuthScreen onAuthenticated={setUser} />
  return <Dashboard user={user} onLogout={() => setUser(null)} />
}

export default App
