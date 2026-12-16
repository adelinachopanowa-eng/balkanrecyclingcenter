// Cookie consent. Google Analytics loads only after the visitor accepts
// (window.brcAnalytics is defined in the page head, see layout.html).
// The choice is kept in localStorage under 'brc-cookies': 'yes' or 'no'.
// Any element with data-cookie-settings reopens the banner.
(function () {
  var KEY = 'brc-cookies';
  var GA_ID = 'G-WKGNDN8CKR';
  var EN = document.documentElement.lang === 'en';
  var T = EN
    ? {
        label: 'Cookies',
        text: 'We use statistics cookies (Google Analytics) only if you accept them. The site works fully without them.',
        more: 'Privacy and cookie policy',
        href: '/en/privacy-policy#cookies',
        accept: 'Accept',
        decline: 'Decline',
      }
    : {
        label: 'Бисквитки',
        text: 'Използваме бисквитки за статистика (Google Analytics) само ако ги приемете. Сайтът работи напълно и без тях.',
        more: 'Политика за лични данни и бисквитки',
        href: '/politika-za-lichni-danni#biskvitki',
        accept: 'Приемам',
        decline: 'Отказвам',
      };

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function store(value) {
    try { localStorage.setItem(KEY, value); } catch (e) {}
  }

  // Stop Google Analytics on this page and delete its cookies.
  function stopAnalytics() {
    window['ga-disable-' + GA_ID] = true;
    var host = location.hostname;
    var domains = ['', '; domain=' + host, '; domain=.' + host.replace(/^www\./, '')];
    document.cookie.split(';').forEach(function (cookie) {
      var name = cookie.split('=')[0].trim();
      if (name !== '_ga' && name.indexOf('_ga_') !== 0) return;
      domains.forEach(function (domain) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domain;
      });
    });
  }

  var banner = null;

  function choose(accepted) {
    store(accepted ? 'yes' : 'no');
    if (accepted) {
      window['ga-disable-' + GA_ID] = false;
      if (window.brcAnalytics) window.brcAnalytics();
    } else {
      stopAnalytics();
    }
    banner.remove();
    banner = null;
  }

  function show() {
    if (banner) return banner;
    banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', T.label);
    banner.innerHTML =
      '<p class="cookie-banner__text">' + T.text + ' <a href="' + T.href + '">' + T.more + '</a></p>' +
      '<div class="cookie-banner__actions">' +
      '<button type="button" class="cookie-banner__btn" data-choice="yes">' + T.accept + '</button>' +
      '<button type="button" class="cookie-banner__btn" data-choice="no">' + T.decline + '</button>' +
      '</div>';
    banner.addEventListener('click', function (event) {
      var button = event.target.closest('[data-choice]');
      if (button) choose(button.dataset.choice === 'yes');
    });
    document.body.appendChild(banner);
    return banner;
  }

  if (!stored()) show();

  document.addEventListener('click', function (event) {
    if (!event.target.closest('[data-cookie-settings]')) return;
    event.preventDefault();
    show().querySelector('button').focus();
  });
})();
