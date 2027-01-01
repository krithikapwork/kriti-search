// The same app is at two links: the members' one, and publisher/, where only the publisher password works.
// Each keeps its own sign-in, songs and folders on the device, so a publisher can be signed in to both.
export const PUB = globalThis.document?.documentElement.dataset.app === 'publisher';
export const STORE = PUB ? 'kriti-publisher' : 'kirtan-search'; // the browser's storage for songs, folders and sign-in
export const TAB = PUB ? 'kriti-publisher' : 'kirtan'; // what one tab remembers
