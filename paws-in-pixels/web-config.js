(() => {
  // Change to true after installing Paws-in-Pixels-Supabase.sql in Supabase.
  // Supabase controls payouts. Never put secret keys here.
  const accountsEnabled = true;
  function localPlay() { window.PocketCredit.configure(null, null); }
  if (accountsEnabled) {
    import('./account.mjs?v=cafb61250a').catch(localPlay);
  } else {
    localPlay();
  }
})();
