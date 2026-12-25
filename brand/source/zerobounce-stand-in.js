// Preloaded into the website's server by build.js. The sign-up form has every address checked by
// ZeroBounce, a paid service outside this computer, so its answer is given here and nothing is sent.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  if (!String(input?.url ?? input).startsWith('https://api.zerobounce.net/')) return real(input, init);
  console.log('ZeroBounce stand-in answered');
  return Promise.resolve(Response.json({ status: 'valid', sub_status: '' }));
};
