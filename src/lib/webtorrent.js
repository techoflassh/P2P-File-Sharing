let clientPromise = null
let clientInstance = null

const ANNOUNCE = [
  'wss://tracker.openwebtorrent.com',      // Official WebTorrent tracker
  'wss://tracker.webtorrent.dev',          // Official WebTorrent dev tracker  
  'wss://tracker.files.fm:7073/announce',  // Files.fm tracker
]

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },  // Removed invalid ?transport=udp
]

function loadScript(src) {
  return new Promise((resolve, reject) => {
    // Check if WebTorrent is already loaded
    if (window.WebTorrent) {
      console.log('WebTorrent already available');
      return resolve();
    }
    
    const existing = document.querySelector(`script[src="${src}"]`)
    if (existing) {
      if (window.WebTorrent) return resolve()
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', (e) => reject(e))
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = (e) => reject(e)
    document.head.appendChild(script)
  })
}

const WEBTORRENT_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/webtorrent@latest/webtorrent.min.js',
  'https://unpkg.com/webtorrent@latest/webtorrent.min.js',
  'https://cdn.jsdelivr.net/npm/webtorrent@1.9.7/webtorrent.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/webtorrent/1.9.7/webtorrent.min.js',
];

async function loadWebTorrentScript() {
  for (const url of WEBTORRENT_CDN_URLS) {
    try {
      console.log(`Trying to load WebTorrent from: ${url}`);
      await loadScript(url);
      if (window.WebTorrent) {
        console.log(`Successfully loaded WebTorrent from: ${url}`);
        return;
      }
    } catch (e) {
      console.warn(`Failed to load from ${url}:`, e);
    }
  }
  throw new Error('Failed to load WebTorrent from all CDN sources');
}

export async function getWebTorrentClient() {
  if (clientInstance) {
    console.log('Returning existing WebTorrent client instance');
    return clientInstance;
  }
  
  if (clientPromise) {
    console.log('Returning existing WebTorrent client promise');
    return clientPromise;
  }
  
  clientPromise = (async () => {
    try {
      console.log('Loading WebTorrent script...');
      await loadWebTorrentScript();
      
      if (!window.WebTorrent) {
        throw new Error('WebTorrent not loaded correctly');
      }
      
      console.log('Creating new WebTorrent client...');
      const client = new window.WebTorrent({
        tracker: {
          rtcConfig: { 
            iceServers: ICE_SERVERS
          }
        }
      });
      
      console.log('WebTorrent client created successfully');
      
      // Add error handling
      client.on('error', (err) => {
        console.error('WebTorrent client error:', err);
      });
      
      client.on('warning', (err) => {
        console.warn('WebTorrent warning:', err);
      });
      
      client._defaultAnnounce = ANNOUNCE;
      clientInstance = client;
      return client;
    } catch (error) {
      console.error('Error initializing WebTorrent client:', error);
      clientPromise = null; // Reset promise to allow retry
      throw error;
    }
  })();
  
  return clientPromise;
}

export const WEBTORRENT_DEFAULTS = { ANNOUNCE }


  