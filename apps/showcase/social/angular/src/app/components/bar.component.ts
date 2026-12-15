import {
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  inject,
  ViewChild,
  type AfterViewInit,
  type OnDestroy,
} from '@angular/core';
import { Router } from '@angular/router';
import { getTotals } from '@awc-ui/showcase-kit/social';
import { ShowcaseComponent } from '../lib/screen.base';
import { DESTINATIONS, destinationIndex, type Destination } from '../lib/routes';

/**
 * The same five destinations, docked at the bottom, below 900px (`app.css`
 * shows exactly one navigation surface at a time).
 *
 * FIVE IS THE CEILING. `awc-navigation-bar` is specified for 3–5 destinations
 * and its manual says so twice; the kit's `DESTINATIONS` is sized for that,
 * which is why the household drill is not a destination.
 *
 * The click is vetoed in the CAPTURE phase, and that is not a style choice:
 * `awc-navigation-tab` reads `event.defaultPrevented` before it acts, and with
 * `href` set it navigates by `window.location.assign()` — a full page load of a
 * single-page application. A bubbling listener would run after that has already
 * been decided. Angular's template event binding has no capture option, so the
 * listener is attached by hand in `ngAfterViewInit` (zone.js patches
 * `addEventListener`, so change detection still runs) and removed on destroy.
 *
 * There is no ⌘-click concession here as there is on the rail: the bar tab is
 * not an anchor at all (`href` does not render one), so the browser has nothing
 * to open in a new tab either way.
 *
 * `value` is not a prop on `awc-navigation-tab` (the rail tab has one, this one
 * reports an index), so the routing key rides on a `data-value` attribute —
 * which `getAttribute` reads back without any coupling to the component.
 */
@Component({
  selector: 'awc-bar',
  standalone: true,
  styles: ':host { display: contents; }',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <awc-navigation-bar
      #bar
      class="shell__bar"
      [attr.aria-label]="t('social.nav.label')"
      [attr.active-index]="activeIndex"
      label-behavior="always"
    >
      @for (destination of destinations; track destination.value) {
        <awc-navigation-tab
          [attr.data-value]="destination.value"
          [attr.icon]="destination.icon"
          [attr.active-icon]="destination.activeIcon"
          [attr.label]="t(destination.labelKey)"
          [attr.href]="withBase(destination.path)"
          [attr.badge-value]="badgeFor(destination)"
        ></awc-navigation-tab>
      }
    </awc-navigation-bar>
  `,
})
export class BarComponent extends ShowcaseComponent implements AfterViewInit, OnDestroy {
  @ViewChild('bar') private bar?: ElementRef<HTMLElement>;

  private readonly router = inject(Router);
  protected readonly destinations = DESTINATIONS;
  private readonly totals = getTotals();

  private readonly onCapturedClick = (event: Event): void => {
    const tab = event
      .composedPath()
      .find(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node.tagName === 'AWC-NAVIGATION-TAB',
      );
    const value = tab?.getAttribute('data-value');
    const destination = DESTINATIONS.find((d) => d.value === value);
    if (!destination) return;
    event.preventDefault();
    void this.router.navigateByUrl(this.appPath(destination.path));
  };

  ngAfterViewInit(): void {
    this.bar?.nativeElement.addEventListener('click', this.onCapturedClick, true);
  }

  ngOnDestroy(): void {
    this.bar?.nativeElement.removeEventListener('click', this.onCapturedClick, true);
  }

  protected get activeIndex(): number {
    return destinationIndex(this.router.url.split('?')[0] || '/');
  }

  protected badgeFor(destination: Destination): string | null {
    /* The badge counts what has not been read. It sits on Activity because
       that is the screen that shows the unread rows — a count on a destination
       that cannot show the thing it counts is a dead end. */
    return destination.value === 'activity' && this.totals.unreadActivityCount > 0
      ? String(this.totals.unreadActivityCount)
      : null;
  }
}
