const inquiryForms = document.querySelectorAll('.booking-form');

inquiryForms.forEach(form => {
  const dialog = form.closest('dialog');
  if (dialog) {
    dialog.addEventListener('close', () => {
      form.reset();
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = false;
      submit.textContent = 'SEND ENQUIRY';
      form.querySelector('.form-status').textContent = '';
      form.querySelector('.form-status').dataset.state = '';
      form.querySelector('.form-fallback').hidden = true;
    });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const submit = form.querySelector('[type="submit"]');
    const status = form.querySelector('.form-status');
    const fallback = form.querySelector('.form-fallback');
    const originalLabel = submit.textContent;

    submit.disabled = true;
    submit.textContent = 'SENDING…';
    status.textContent = 'Sending your enquiry…';
    status.dataset.state = 'sending';
    fallback.hidden = true;

    const accessKey = window.WEB3FORMS_ACCESS_KEY?.trim();
    if (!accessKey || accessKey === 'YOUR_WEB3FORMS_ACCESS_KEY') {
      status.textContent = 'The enquiry form is not configured yet. Please email Evayoung Photography directly.';
      status.dataset.state = 'error';
      fallback.hidden = false;
      submit.disabled = false;
      submit.textContent = originalLabel;
      return;
    }

    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      payload.access_key = accessKey;
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      if (!response.ok || result?.success !== true) {
        throw new Error(result?.message || result?.body?.message || `Web3Forms returned ${response.status}.`);
      }

      const name = form.elements.namedItem('name').value.trim();
      form.reset();
      form.querySelector('[type="submit"]').textContent = 'SENT';
      status.textContent = `Thank you${name ? `, ${name}` : ''}. Your enquiry was submitted. We’ll reply to the email you provided.`;
      status.dataset.state = 'success';
    } catch (error) {
      console.error('Web3Forms enquiry submission failed:', error);
      status.textContent = 'We couldn’t send your enquiry just now. Please try again or email Evayoung Photography directly.';
      status.dataset.state = 'error';
      fallback.hidden = false;
      submit.disabled = false;
      submit.textContent = originalLabel;
    }
  });
});
