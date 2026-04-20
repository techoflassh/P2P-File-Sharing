import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { formatBytes, formatDuration } from './utils/format.js'
import { SERVER_URL } from './config.js'
import { getWebTorrentClient, WEBTORRENT_DEFAULTS } from './lib/webtorrent.js'
import TypingLine from './components/TypingLine.jsx'

function TerminalLine({ children }) {
  return (
    <div className="text-green-400 font-mono text-sm leading-relaxed">{children}</div>
  )
}

export default function App() {
  const [view, setView] = useState('share')
  const [file, setFile] = useState(null)
  const [shareLink, setShareLink] = useState('')
  const [creating, setCreating] = useState(false)
  const [magnetURI, setMagnetURI] = useState('')
  const [receiveLink, setReceiveLink] = useState('')
  const [downloadStarted, setDownloadStarted] = useState(false)

  // Function to generate share link
  function generateShareLink(magnet) {
    return `${window.location.origin}${window.location.pathname}?magnet=${encodeURIComponent(magnet)}`
  }

  // Function to start download from magnet link
  const startDownload = async (magnet) => {
    if (!magnet || downloadStarted) return;
    
    setStatus('downloading');
    pushLog(`Starting download from magnet link...`);
    setDownloadStarted(true);
    
    try {
      const client = await getWebTorrentClient();
      
      // Extract info hash from magnet link to check for duplicates
      const infoHashMatch = magnet.match(/xt=urn:btih:([a-fA-F0-9]{40})/);
      const infoHash = infoHashMatch ? infoHashMatch[1].toLowerCase() : null;
      
      // Check if torrent already exists
      let torrent = infoHash ? client.get(infoHash) : null;
      
      if (torrent) {
        pushLog(`Torrent already exists, reusing...`);
      } else {
        // Add the torrent if it doesn't exist
        torrent = client.add(magnet, { announce: WEBTORRENT_DEFAULTS.ANNOUNCE, maxWebConns: 150 });
      }
      
      // Handle torrent events
      const setupTorrentHandlers = (t) => {
        pushLog(`Downloading ${t.name || 'file'}...`);
        
        const updateStats = () => {
          setStats({
            progress: t.progress,
            downloadSpeed: t.downloadSpeed,
            uploadSpeed: t.uploadSpeed,
            timeRemaining: t.timeRemaining / 1000
          });
        };
        
        // Log peer count periodically until connected
        let peerLogInterval = setInterval(() => {
          const numPeers = t.numPeers || 0;
          if (numPeers === 0) {
            pushLog(`Waiting for peers...`);
          } else {
            clearInterval(peerLogInterval);
          }
        }, 5000);
        
        t.on('download', () => {
          updateStats();
        });
        
        t.on('wire', (wire) => {
          pushLog(`Peer connected!`);
        });
        
        t.on('done', () => {
          clearInterval(peerLogInterval);
          pushLog(`Download complete: ${t.name || 'file'}`);
          setStatus('complete');
          updateStats();
          
          // Create download link for the file
          const file = t.files[0];
          file.getBlob((err, blob) => {
            if (err) {
              pushLog(`Error creating download: ${err.message}`);
              return;
            }
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = file.name;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
          });
        });

        t.on('error', (err) => {
          clearInterval(peerLogInterval);
          console.error('Torrent error:', err);
          pushLog(`Error: ${err.message}`);
          setStatus('error');
        });
        
        // Check if already complete (for reused torrents)
        if (t.progress === 1 && t.done) {
          clearInterval(peerLogInterval);
          pushLog(`Torrent already complete! Saving file...`);
          setStatus('complete');
          const file = t.files[0];
          file.getBlob((err, blob) => {
            if (err) {
              pushLog(`Error creating download: ${err.message}`);
              return;
            }
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = file.name;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
          });
        }
        
        // Initial stats update
        updateStats();
      };
      
      // If torrent is ready (metadata loaded), set up handlers immediately
      if (torrent.ready) {
        setupTorrentHandlers(torrent);
      } else {
        torrent.on('ready', () => setupTorrentHandlers(torrent));
      }
      
    } catch (error) {
      console.error('Download error:', error);
      pushLog(`Error: ${error.message}`);
      setStatus('error');
    }
  };

  // Check for magnet link in URL on component mount
  useEffect(() => {
    // Make startDownload available globally
    if (typeof window !== 'undefined') {
      window.startDownload = startDownload;
    }

    // Check for magnet link in URL
    const urlSearchParams = new URLSearchParams(window.location.search);
    let urlMagnet = urlSearchParams.get('magnet');
    
    // Handle double-encoding if present
    if (urlMagnet) {
      // Try to decode if it looks double-encoded
      if (urlMagnet.includes('%3A') || urlMagnet.includes('%25')) {
        try {
          urlMagnet = decodeURIComponent(urlMagnet);
        } catch (e) {
          console.log('Already decoded or invalid encoding');
        }
      }
      
      if (urlMagnet.startsWith('magnet:')) {
        console.log('Found magnet link in URL:', urlMagnet);
        setMagnetURI(urlMagnet);
        setReceiveLink(urlMagnet);
        setView('receive');
        // Delay to ensure WebTorrent is ready
        setTimeout(() => startDownload(urlMagnet), 500);
      }
    }
  }, []);
  const [status, setStatus] = useState('idle');
  const [stats, setStats] = useState({ 
    progress: 0, 
    downloadSpeed: 0, 
    uploadSpeed: 0, 
    timeRemaining: Infinity 
  });
  const [logs, setLogs] = useState([]);

  function pushLog(message) {
    setLogs((prev) => [...prev.slice(-200), `${new Date().toLocaleTimeString()} - ${message}`])
  }

  return (
    <div className="min-h-dvh bg-black text-gray-200">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <motion.h1
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="text-2xl font-mono text-green-400 mb-6"
        >
          $ p2p-file-share
        </motion.h1>

        <div className="rounded-lg border border-green-900/40 bg-zinc-950 p-4">
          {view === 'home' && (
            <div className="space-y-4">
              <TypingLine text="Welcome. Choose an action:" />
              <div className="flex gap-3">
                <button
                  onClick={() => setView('share')}
                  className="px-3 py-2 bg-green-600/10 text-green-400 border border-green-700 rounded hover:bg-green-600/20"
                >
                  Share a File
                </button>
              </div>
            </div>
          )}

          {view === 'share' && (
            <div className="space-y-3">
              <TerminalLine>Mode: Share</TerminalLine>
              <TerminalLine>[Step] Pick a file to generate a link.</TerminalLine>
              <input
                type="file"
                className="block w-full text-sm text-gray-300 file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:text-sm file:font-mono file:bg-green-600/20 file:text-green-300 hover:file:bg-green-600/30"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              {file && (
                <div className="mt-2 rounded border border-green-900/40 p-3">
                  <TerminalLine>File: {file.name}</TerminalLine>
                  <TerminalLine>Size: {formatBytes(file.size)}</TerminalLine>
                  {file.size > 2 * 1024 * 1024 * 1024 && (
                    <div className="mt-2 text-yellow-500 text-xs font-mono border-t border-yellow-500/30 pt-2">
                       ⚠ Warning: Files over 2GB may freeze or crash the browser during hashing due to memory limits.
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2">
                <button
                  disabled={!file || creating}
                  onClick={async () => {
                    if (!file) return;
                    setCreating(true);
                    pushLog('Preparing file for sharing...');
                    setStatus('seeding');
                    
                    try {
                      const client = await getWebTorrentClient();
                      client.seed(file, { announce: WEBTORRENT_DEFAULTS.ANNOUNCE, maxWebConns: 150 }, (torrent) => {
                        setMagnetURI(torrent.magnetURI);
                        
                        // Create the shareable link (no double encoding - URLSearchParams handles it)
                        const url = new URL(window.location.origin + window.location.pathname);
                        url.searchParams.set('magnet', torrent.magnetURI);
                        const shareableLink = url.toString();
                        setShareLink(shareableLink);
                        
                        // Copy to clipboard
                        navigator.clipboard.writeText(shareableLink).then(() => {
                          pushLog('Shareable link copied to clipboard!');
                        });
                        
                        pushLog('File is ready to share! Link copied to clipboard.');
                        pushLog('Keep this tab open - you are the seeder!');
                        
                        torrent.on('upload', (bytes) => {
                          setStats(s => ({
                            ...s,
                            uploadSpeed: torrent.uploadSpeed,
                            downloadSpeed: torrent.downloadSpeed
                          }));
                        });
                        
                        torrent.on('wire', (wire) => {
                          pushLog(`Peer connected: ${wire.remoteAddress || 'unknown'}`);
                        });
                        
                        torrent.on('error', (err) => {
                          console.error('Torrent error:', err);
                          pushLog(`Torrent error: ${err.message}`);
                        });
                      });
                    } catch (error) {
                      console.error('Error sharing file:', error);
                      pushLog(`Error: ${error.message}`);
                      setStatus('error');
                    } finally {
                      setCreating(false);
                    }
                  }}
                  className="px-4 py-2 bg-green-600/20 text-green-300 border border-green-700 rounded-md disabled:opacity-50 hover:bg-green-600/30 transition-colors"
                >
                  {creating ? 'Preparing Share Link...' : 'Share File'}
                </button>
              </div>

              {shareLink && (
                <div className="mt-3 rounded border border-green-900/40 p-3 break-words">
                  <TerminalLine>Share this link (copied to clipboard):</TerminalLine>
                  <div className="font-mono text-xs text-green-300 mt-1 break-all">{shareLink}</div>
                </div>
              )}


              {(status === 'seeding' || status === 'downloading') && (
                <div className="mt-3 space-y-2">
                  <div className="w-full h-2 bg-zinc-800 rounded overflow-hidden">
                    <motion.div
                      initial={{ width: '2%' }}
                      animate={{ width: `${Math.max(2, Math.floor((stats.progress || 0) * 100))}%` }}
                      transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                      className="h-full bg-green-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-300 font-mono">
                    <div>Down: {formatBytes(stats.downloadSpeed)}/s</div>
                    <div>Up: {formatBytes(stats.uploadSpeed)}/s</div>
                    <div>Prog: {Math.round((stats.progress || 0) * 100)}%</div>
                    <div>ETA: {formatDuration(stats.timeRemaining)}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {view === 'receive' && (
            <div className="space-y-3">
              <TerminalLine>Mode: Receive</TerminalLine>
              <TerminalLine>[Step] Paste the share link to accept the file.</TerminalLine>
              <input
                type="text"
                placeholder="Paste magnet link or share URL"
                value={receiveLink}
                onChange={(e) => setReceiveLink(e.target.value)}
                className="w-full bg-black/50 border border-cyan-900/40 rounded px-3 py-2 text-sm font-mono"
              />
              <div>
                <button
                  onClick={async () => {
                    console.log('Accept File button clicked');
                    if (!receiveLink) {
                      console.log('No receiveLink provided');
                      pushLog('Error: No link provided');
                      return;
                    }
                    
                    console.log('Processing receiveLink:', receiveLink);
                    let magnetLink = receiveLink.trim();
                    
                    // If it's a URL with a magnet parameter, extract it
                    if (magnetLink.includes('http')) {
                      try {
                        const url = new URL(magnetLink);
                        let magnetParam = url.searchParams.get('magnet');
                        if (magnetParam) {
                          // Handle double-encoding if present
                          if (magnetParam.includes('%3A') || magnetParam.includes('%25')) {
                            try {
                              magnetParam = decodeURIComponent(magnetParam);
                            } catch (e) {
                              console.log('Already decoded');
                            }
                          }
                          magnetLink = magnetParam;
                          console.log('Extracted magnet link from URL:', magnetLink);
                        }
                      } catch (e) {
                        console.error('Error parsing URL:', e);
                      }
                    }
                    
                    if (!magnetLink.startsWith('magnet:')) {
                      console.log('Invalid magnet link format:', magnetLink);
                      pushLog('Error: Invalid magnet link. Please paste the share URL or a magnet: link');
                      return;
                    }
                    console.log('Valid magnet link detected');
                    
                    setMagnetURI(magnetLink);
                    setStatus('downloading');
                    pushLog(`Starting download from magnet link...`);
                    
                    try {
                      console.log('Getting WebTorrent client...');
                      const client = await getWebTorrentClient();
                      console.log('WebTorrent client obtained:', client ? 'Client exists' : 'Client is null/undefined');
                      
                      if (!client) {
                        pushLog('Error: Failed to initialize WebTorrent client');
                        setStatus('error');
                        return;
                      }
                      
                      // Extract info hash to check for duplicates
                      const infoHashMatch = magnetLink.match(/xt=urn:btih:([a-fA-F0-9]{40})/);
                      const infoHash = infoHashMatch ? infoHashMatch[1].toLowerCase() : null;
                      
                      // Check if torrent already exists
                      let torrent = infoHash ? client.get(infoHash) : null;
                      
                      if (torrent) {
                        console.log('Torrent already exists, reusing...');
                        pushLog('Torrent already downloading...');
                      } else {
                        console.log('Adding torrent with options:', {
                          announce: WEBTORRENT_DEFAULTS.ANNOUNCE,
                          maxWebConns: 150
                        });
                        torrent = client.add(magnetLink, { 
                          announce: WEBTORRENT_DEFAULTS.ANNOUNCE, 
                          maxWebConns: 150 
                        });
                      }
                      
                      const setupTorrentHandlers = (t) => {
                        console.log('Torrent ready:', t.magnetURI);
                        pushLog(`Downloading ${t.name || 'file'}...`);
                        
                        const updateStats = () => {
                          setStats({
                            progress: t.progress,
                            downloadSpeed: t.downloadSpeed,
                            uploadSpeed: t.uploadSpeed,
                            timeRemaining: t.timeRemaining / 1000
                          });
                        };
                        
                        t.on('download', (bytes) => {
                          updateStats();
                          pushLog(`Downloaded ${formatBytes(bytes)}`);
                        });
                        
                        t.on('wire', (wire) => {
                          pushLog(`Peer connected: ${wire.remoteAddress || 'unknown'}`);
                        });
                        
                        t.on('done', async () => {
                          pushLog('Download complete');
                          try {
                            const file = t.files[0];
                            if (window.showSaveFilePicker && file.stream) {
                              const handle = await window.showSaveFilePicker({
                                suggestedName: file.name,
                              });
                              const writable = await handle.createWritable();
                              const readable = file.stream();
                              await readable.pipeTo(writable);
                            } else {
                              await new Promise((resolve, reject) => {
                                file.getBlob((err, blob) => {
                                  if (err) return reject(err);
                                  const a = document.createElement('a');
                                  a.href = URL.createObjectURL(blob);
                                  a.download = file.name;
                                  document.body.appendChild(a);
                                  a.click();
                                  window.URL.revokeObjectURL(a.href);
                                  document.body.removeChild(a);
                                  resolve();
                                });
                              });
                            }
                            setStatus('complete');
                            setStats(s => ({ ...s, progress: 1, timeRemaining: 0 }));
                          } catch (err) {
                            pushLog(`Save error: ${err?.message || err}`);
                            setStatus('error');
                          }
                        });
                        
                        t.on('error', (err) => {
                          console.error('Torrent error:', err);
                          pushLog(`Error: ${err?.message || err}`);
                          setStatus('error');
                        });
                        
                        // Initial stats update
                        updateStats();
                      };
                      
                      // If torrent is ready, set up handlers immediately
                      if (torrent.ready) {
                        setupTorrentHandlers(torrent);
                      } else {
                        torrent.on('ready', () => setupTorrentHandlers(torrent));
                      }
                      
                    } catch (error) {
                      console.error('Download error:', error);
                      pushLog(`Error: ${error.message}`);
                      setStatus('error');
                    }
                  }}
                  className="px-3 py-2 bg-cyan-600/20 text-cyan-300 border border-cyan-700 rounded hover:bg-cyan-600/30"
                >
                  Accept File
                </button>
              </div>

              {status === 'downloading' && (
                <div className="mt-3 space-y-2">
                  <div className="w-full h-2 bg-zinc-800 rounded overflow-hidden">
                    <motion.div
                      initial={{ width: '0%' }}
                      animate={{ width: `${Math.max(0, Math.floor((stats.progress || 0) * 100))}%` }}
                      transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                      className="h-full bg-cyan-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-300 font-mono">
                    <div>Progress: {Math.round((stats.progress || 0) * 100)}%</div>
                    <div>Speed: {formatBytes(stats.downloadSpeed)}/s</div>
                    <div>ETA: {formatDuration(stats.timeRemaining)}</div>
                    <div>Up: {formatBytes(stats.uploadSpeed)}/s</div>
                  </div>
                </div>
              )}

              {status === 'complete' && (
                <div className="mt-3 p-3 rounded border border-green-700 bg-green-900/20">
                  <TerminalLine>✓ Download complete!</TerminalLine>
                </div>
              )}              {logs.length > 0 && (
                <div className="mt-4">
                  <TerminalLine>Logs:</TerminalLine>
                  <div className="mt-1 max-h-48 overflow-auto space-y-1">
                    {logs.map((l, i) => (
                      <div key={i} className="text-xs font-mono text-green-300/80">{l}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

