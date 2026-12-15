import { newE2EPage } from '@stencil/core/testing';

describe('awc-time-picker managed form lifecycle', () => {
  it('discards a draft on reset and distinguishes history from autofill', async () => {
    const page = await newE2EPage();
    await page.setContent('<form><awc-time-picker name="time" format="24h" value="08:30"></awc-time-picker></form>');
    const picker = await page.find('awc-time-picker');
    picker.setProperty('awcManagedValue', { value: '09:05' });
    await page.waitForChanges();
    const changes = await picker.spyOnEvent('mdChange');
    const lifecycle = await picker.spyOnEvent('awc-form-lifecycle');
    const formValue = () => page.evaluate(() => new FormData(document.querySelector('form')!).get('time'));

    const trigger = await page.find('awc-time-picker >>> [part="trigger"]');
    await trigger.click();
    await page.waitForChanges();
    await page.keyboard.type('11');
    await page.evaluate(() => document.querySelector('form')!.reset());
    await page.waitForChanges();
    expect(await page.find('awc-time-picker >>> [role="dialog"]')).toBeNull();
    expect(await formValue()).toBe('09:05');
    expect(changes).not.toHaveReceivedEvent();

    await page.evaluate(() => {
      const picker = document.querySelector('awc-time-picker') as unknown as {
        formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
      };
      picker.formStateRestoreCallback('03:00', 'restore');
    });
    await page.waitForChanges();
    expect(await formValue()).toBe('09:05');
    expect(lifecycle.events.map(event => event.detail)).toEqual([
      { source: 'formReset', value: '09:05' },
      { source: 'stateRestore', value: '03:00' },
    ]);
    expect(changes).not.toHaveReceivedEvent();

    await page.evaluate(() => {
      const picker = document.querySelector('awc-time-picker') as unknown as {
        formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
      };
      picker.formStateRestoreCallback('15:20', 'autocomplete');
    });
    await page.waitForChanges();
    expect(await formValue()).toBe('15:20');
    expect(changes.events.map(event => event.detail.value)).toEqual(['15:20']);
  });
});
