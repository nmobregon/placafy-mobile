import { Component, input, output, computed, inject } from '@angular/core';
import {
  ActionSheetController,
  IonCard,
  IonCardContent,
  IonNote,
  IonButton,
  IonIcon,
  ToastController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { flagOutline, shareSocialOutline } from 'ionicons/icons';
import { Message, ReportReason } from '../../models/message.model';
import { PlateBadgeComponent } from '../plate-badge/plate-badge.component';
import { timeAgo } from '../../utils/time.utils';
import { I18nService } from '../../i18n/i18n.service';
import { SocialShareService } from '../../services/social-share.service';
import { MessageService } from '../../services/message.service';

@Component({
  selector: 'app-message-card',
  imports: [IonCard, IonCardContent, IonNote, IonButton, IonIcon, PlateBadgeComponent],
  templateUrl: './message-card.component.html',
  styleUrls: ['./message-card.component.scss'],
})
export class MessageCardComponent {
  protected i18n = inject(I18nService);
  private socialShare = inject(SocialShareService);
  private messageService = inject(MessageService);
  private actionSheetController = inject(ActionSheetController);
  private toastController = inject(ToastController);
  message = input.required<Message>();
  showPlate = input<boolean>(true);
  plateTapped = output<string>();

  relativeTime = computed(() => timeAgo(this.message().createdAt));

  onPlateTap(event: Event) {
    event.stopPropagation();
    this.plateTapped.emit(this.message().plateNumber);
  }

  constructor() {
    addIcons({ shareSocialOutline, flagOutline });
  }

  async shareMessage(event: Event) {
    event.stopPropagation();
    const message = this.message();
    await this.socialShare.share({
      title: this.i18n.t('share.messageTitle', { plate: message.plateNumber }),
      description: this.i18n.t('share.messageDescription', { message: message.text }),
      url: this.socialShare.messageUrl(message.plateNumber, message.id),
    });
  }

  async reportMessage(event: Event) {
    event.stopPropagation();
    const sheet = await this.actionSheetController.create({
      header: this.i18n.t('report.title'),
      buttons: [
        { text: this.i18n.t('report.spam'), data: 'spam' },
        { text: this.i18n.t('report.abuse'), data: 'abuse' },
        { text: this.i18n.t('report.personalData'), data: 'personal_data' },
        { text: this.i18n.t('report.other'), data: 'other' },
        { text: this.i18n.t('report.cancel'), role: 'cancel' },
      ],
    });
    await sheet.present();
    const result = await sheet.onDidDismiss<ReportReason>();
    if (!result.data) {
      return;
    }

    try {
      await this.messageService.reportMessage(this.message().id, result.data);
      const toast = await this.toastController.create({
        message: this.i18n.t('report.thanks'),
        duration: 2000,
        position: 'top',
      });
      await toast.present();
    } catch {
      const toast = await this.toastController.create({
        message: this.i18n.t('report.error'),
        duration: 2200,
        position: 'top',
        color: 'danger',
      });
      await toast.present();
    }
  }
}
