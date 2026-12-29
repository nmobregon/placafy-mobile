import { Component, inject } from '@angular/core';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
} from '@ionic/angular/standalone';
import { I18nService } from '../../i18n/i18n.service';

@Component({
  selector: 'app-profile',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonContent,
  ],
  templateUrl: 'profile.page.html',
  styleUrls: ['profile.page.scss'],
})
export class ProfilePage {
  protected i18n = inject(I18nService);
}
