// Sends the site's enquiry forms (<form data-enquiry="...">).
// The form's action is the Formspree endpoint (https://formspree.io/f/...),
// or a mailto: address while no Formspree form is set up – then the visitor's
// e-mail program opens with the enquiry already written. See build.mjs.
(function () {
  // Messages follow the page language (<html lang>). The e-mail the team
  // receives stays in Bulgarian: English forms send Bulgarian field names.
  var EN = document.documentElement.lang === 'en';
  var T = EN
    ? {
        phone: '+359 877 775 577',
        checkEmail: 'Check the e-mail address.',
        sentTitle: 'Your enquiry has been sent',
        sentText: 'Thank you. We will contact you on the phone number or e-mail address you left.',
        urgent: 'If it is urgent, call ',
        mailOpened: 'We opened a new e-mail with your enquiry – send it from your e-mail program. If it did not open, write to ',
        orCall: ' or call ',
        sending: 'Sending…',
        failed: 'The enquiry was not sent. Try again or call ',
      }
    : {
        phone: '0877 775 577',
        checkEmail: 'Проверете e-mail адреса.',
        sentTitle: 'Запитването е изпратено',
        sentText: 'Благодарим! Ще се свържем с вас на телефона или e-mail адреса, които оставихте.',
        urgent: 'Ако е спешно, обадете се на ',
        mailOpened: 'Отворихме ново писмо с вашето запитване – изпратете го от пощенската си програма. Ако не се отвори, пишете ни на ',
        orCall: ' или се обадете на ',
        sending: 'Изпращане…',
        failed: 'Запитването не беше изпратено. Опитайте отново или се обадете на ',
      };
  var PHONE = T.phone;
  var PHONE_HREF = 'tel:+359877775577';
  var EMAIL = 'balkanrecyclingcenter@gmail.com';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var uid = 0;

  function phoneLink() {
    return '<a href="' + PHONE_HREF + '">' + PHONE + '</a>';
  }

  function setError(input, message) {
    var field = input.closest('.field');
    var error = field.querySelector('.field__error');
    if (!error) {
      error = document.createElement('span');
      error.className = 'field__error';
      error.id = (input.id || 'field-' + ++uid) + '-error';
      field.appendChild(error);
      input.setAttribute('aria-describedby', ((input.getAttribute('aria-describedby') || '') + ' ' + error.id).trim());
    }
    error.textContent = message;
    input.setAttribute('aria-invalid', 'true');
  }

  function clearError(input) {
    var field = input.closest('.field');
    var error = field && field.querySelector('.field__error');
    if (error) error.textContent = '';
    input.removeAttribute('aria-invalid');
  }

  function validate(form) {
    var invalid = [];
    form.querySelectorAll('[required]').forEach(function (input) {
      if (!input.value.trim()) invalid.push([input, input.dataset.error]);
    });
    var contacts = form.querySelectorAll('[data-contact]');
    var filled = Array.prototype.filter.call(contacts, function (input) { return input.value.trim(); });
    if (contacts.length && !filled.length) invalid.push([contacts[0], contacts[0].dataset.error]);
    form.querySelectorAll('input[type="email"]').forEach(function (input) {
      var value = input.value.trim();
      if (value && !EMAIL_RE.test(value)) invalid.push([input, T.checkEmail]);
    });
    invalid.forEach(function (item) { setError(item[0], item[1]); });
    if (invalid.length) invalid[0][0].focus();
    return !invalid.length;
  }

  // Field names are the labels the team reads in the e-mail.
  function collect(form) {
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled || el.type === 'submit') return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      var value = el.value.trim();
      if (!value) return;
      data[el.name] = data[el.name] ? data[el.name] + ', ' + value : value;
    });
    form.querySelectorAll('[data-contact]').forEach(function (input) {
      if (!data._replyto && EMAIL_RE.test(input.value.trim())) data._replyto = input.value.trim();
    });
    data['Страница'] = location.origin + location.pathname;
    return data;
  }

  function showStatus(form, html, kind) {
    var status = form.querySelector('.form-status');
    if (!status) {
      status = document.createElement('p');
      form.insertBefore(status, form.querySelector('.form__actions'));
    }
    status.className = 'form-status form-status--' + kind;
    status.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    status.innerHTML = html;
  }

  function showSent(form) {
    var done = document.createElement('div');
    done.className = 'form-done';
    done.setAttribute('role', 'status');
    done.tabIndex = -1;
    done.innerHTML =
      '<svg class="form-done__mark" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="22"></circle><path d="M13 22.5l6 6 12-13" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path></svg>' +
      '<h3 class="form-done__title">' + T.sentTitle + '</h3>' +
      '<p>' + T.sentText + '</p>' +
      '<p>' + T.urgent + phoneLink() + '.</p>';
    form.appendChild(done);
    form.classList.add('is-sent');
    done.focus();
  }

  function openMail(data) {
    var lines = [];
    Object.keys(data).forEach(function (key) {
      if (key.charAt(0) !== '_') lines.push(key + ': ' + data[key]);
    });
    location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(data._subject || 'Запитване от сайта') +
      '&body=' + encodeURIComponent(lines.join('\n'));
  }

  document.querySelectorAll('form[data-enquiry]').forEach(function (form) {
    var button = form.querySelector('[type="submit"]');
    var label = button.textContent;

    form.addEventListener('input', function (e) {
      if (e.target.hasAttribute('aria-invalid')) clearError(e.target);
      if (e.target.hasAttribute('data-contact')) form.querySelectorAll('[data-contact]').forEach(clearError);
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.classList.contains('is-busy') || !validate(form)) return;
      var data = collect(form);
      var action = form.getAttribute('action');

      if (action.indexOf('mailto:') === 0) {
        openMail(data);
        showStatus(form, T.mailOpened + '<a href="mailto:' + EMAIL + '">' + EMAIL + '</a>' + T.orCall + phoneLink() + '.', 'note');
        return;
      }

      form.classList.add('is-busy');
      button.disabled = true;
      button.textContent = T.sending;
      fetch(action, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
        .then(function (response) {
          if (!response.ok) throw new Error(response.status);
          showSent(form);
          if (window.gtag) window.gtag('event', 'generate_lead', { form_name: form.dataset.enquiry });
        })
        .catch(function () {
          showStatus(form, T.failed + phoneLink() + '.', 'error');
        })
        .then(function () {
          form.classList.remove('is-busy');
          button.disabled = false;
          button.textContent = label;
        });
    });
  });
})();
