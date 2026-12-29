import { Component, inject } from '@angular/core';
import { IonApp, IonButton, IonRouterOutlet } from '@ionic/angular/standalone';
import { initFirebaseAnalytics } from './services/firebase-init';
import { PushSubscriptionService } from './services/push-subscription.service';
import { ConsentService } from './services/consent.service';
import { I18nService } from './i18n/i18n.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  imports: [IonApp, IonButton, IonRouterOutlet],
})
export class AppComponent {
  protected consent = inject(ConsentService);
  protected i18n = inject(I18nService);

  constructor() {
    inject(PushSubscriptionService).initWebForegroundListener();
    if (this.consent.allowsAnalytics()) {
      initFirebaseAnalytics();
    }
  }

  acceptAnalytics(): void {
    this.consent.accept();
    initFirebaseAnalytics();
  }

  rejectAnalytics(): void {
    this.consent.reject();
  }
}
