import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
// The demos use raw custom elements. Each public component entry registers
// its element and any elements it renders inside its shadow root.
import '@awc-ui/core/components/awc-app-bar';
import '@awc-ui/core/components/awc-badge';
import '@awc-ui/core/components/awc-bottom-sheet';
import '@awc-ui/core/components/awc-button';
import '@awc-ui/core/components/awc-card';
import '@awc-ui/core/components/awc-checkbox';
import '@awc-ui/core/components/awc-chip';
import '@awc-ui/core/components/awc-date-picker';
import '@awc-ui/core/components/awc-dialog';
import '@awc-ui/core/components/awc-divider';
import '@awc-ui/core/components/awc-fab';
import '@awc-ui/core/components/awc-icon-button';
import '@awc-ui/core/components/awc-list';
import '@awc-ui/core/components/awc-list-item';
import '@awc-ui/core/components/awc-menu';
import '@awc-ui/core/components/awc-menu-item';
import '@awc-ui/core/components/awc-navigation-bar';
import '@awc-ui/core/components/awc-navigation-rail';
import '@awc-ui/core/components/awc-navigation-rail-tab';
import '@awc-ui/core/components/awc-navigation-tab';
import '@awc-ui/core/components/awc-progress-indicator';
import '@awc-ui/core/components/awc-radio';
import '@awc-ui/core/components/awc-rating';
import '@awc-ui/core/components/awc-select';
import '@awc-ui/core/components/awc-select-option';
import '@awc-ui/core/components/awc-slider';
import '@awc-ui/core/components/awc-snackbar';
import '@awc-ui/core/components/awc-sub-menu-item';
import '@awc-ui/core/components/awc-switch';
import '@awc-ui/core/components/awc-tab';
import '@awc-ui/core/components/awc-tabs';
import '@awc-ui/core/components/awc-text-field';
import '@awc-ui/core/components/awc-tooltip';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [provideZonelessChangeDetection()],
}).catch(err => console.error(err));
