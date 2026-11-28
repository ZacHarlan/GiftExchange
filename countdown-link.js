// countdown.html exists so that a shared link has its own preview picture; anyone who opens it
// is taken straight to the countdown inside the app.
if (typeof window !== 'undefined' && window.location && typeof window.location.replace === 'function') {
    window.location.replace('./#countdown');
}
