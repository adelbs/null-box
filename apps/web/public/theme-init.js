// Aplica o tema antes da primeira pintura. As cores são as de fundo de src/platform/theme.css.
;(function () {
  var t = localStorage.getItem('theme') || 'system'
  if (t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark')
    document.querySelector('meta[name="theme-color"]').setAttribute('content', '#171615')
  }
})()
