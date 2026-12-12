export function formsDemoMarkup() {
  return `<form id="handbook-account-form" class="handbook-form">
    <div class="handbook-form-fields">
      <md-text-field id="handbook-name" name="name" label="Full name" autocomplete="name" required min-length="2" supporting-text="Use the name your team knows you by" reserve-supporting-space></md-text-field>
      <md-text-field id="handbook-email" name="email" label="Work email" type="email" autocomplete="email" inputmode="email" required supporting-text="We'll use this for account access" reserve-supporting-space></md-text-field>
    </div>
    <label class="handbook-form-terms"><md-checkbox id="handbook-terms" name="terms" value="accepted" required></md-checkbox><span>I agree to the terms of service</span></label>
    <div class="handbook-form-actions">
      <md-button type="submit" variant="filled" size="sm">Create account</md-button>
      <md-button type="reset" variant="text" size="sm">Clear form</md-button>
    </div>
    <p class="handbook-form-status" role="status" aria-live="polite">Try taken@example.com to see an email error. This example stays in your browser.</p>
  </form>`;
}

export function bindFormsDemo(reader) {
  const form = reader.querySelector('#handbook-account-form');
  if (!form) return;
  const email = form.querySelector('#handbook-email');
  const status = form.querySelector('.handbook-form-status');

  email.addEventListener('mdInput', () => {
    void email.setCustomValidity('');
    if (status.dataset.state === 'error') {
      delete status.dataset.state;
      status.textContent = 'Submit again to check the new address.';
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));

    // A deterministic local response makes the server-error state testable.
    if (data.email.toLowerCase() === 'taken@example.com') {
      await email.setCustomValidity('This email already has an account.');
      await email.reportValidity();
      status.dataset.state = 'error';
      status.textContent = 'Review the email address and try again.';
      return;
    }

    status.dataset.state = 'success';
    status.textContent = `Account details ready for ${data.name}.`;
  });

  form.addEventListener('reset', () => {
    void email.setCustomValidity('');
    delete status.dataset.state;
    queueMicrotask(() => {
      status.textContent = 'Form cleared. Enter your details to continue.';
    });
  });
}
