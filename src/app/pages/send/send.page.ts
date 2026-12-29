import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline } from 'ionicons/icons';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonSpinner, IonButtons, IonBackButton,
  ToastController,
} from '@ionic/angular/standalone';
import { MessageService } from '../../services/message.service';
import { PlateValidationService } from '../../services/plate-validation.service';
import { I18nService } from '../../i18n/i18n.service';

type ReasonId = 'lights' | 'blocking' | 'tire' | 'window' | 'thanks' | 'alarm';

@Component({
  selector: 'app-send',
  imports: [
    FormsModule, IonHeader, IonToolbar, IonTitle, IonContent,
    IonSpinner, IonButtons, IonBackButton,
  ],
  templateUrl: 'send.page.html',
  styleUrls: ['send.page.scss'],
})
export class SendPage {
  readonly plateNumberMaxLength = 14;
  readonly senderNameMaxLength = 50;
  readonly messageTextMaxLength = 300;
  private messageService = inject(MessageService);
  private route = inject(ActivatedRoute);
  private toastController = inject(ToastController);
  protected plateService = inject(PlateValidationService);
  protected i18n = inject(I18nService);

  plateNumber = signal('');
  senderName = signal('');
  messageText = signal('');
  selectedReason = signal<ReasonId | null>(null);
  sending = signal(false);
  plateTouched = signal(false);

  reasons = computed(() => [
    { id: 'lights' as const, label: this.i18n.t('send.reason.lights'), text: this.i18n.t('send.recommendedExample1') },
    { id: 'blocking' as const, label: this.i18n.t('send.reason.blocking'), text: this.i18n.t('send.recommendedExample2') },
    { id: 'window' as const, label: this.i18n.t('send.reason.window'), text: this.i18n.t('send.recommendedExample4') },
    { id: 'tire' as const, label: this.i18n.t('send.reason.tire'), text: this.i18n.t('send.recommendedExample3') },
    { id: 'alarm' as const, label: this.i18n.t('send.reason.alarm'), text: this.i18n.t('send.recommendedExample6') },
    { id: 'thanks' as const, label: this.i18n.t('send.reason.thanks'), text: this.i18n.t('send.recommendedExample5') },
  ]);

  plateValidation = computed(() => this.plateService.validate(this.plateNumber()));
  composedText = computed(() => {
    const reason = this.reasons().find((item) => item.id === this.selectedReason())?.text ?? '';
    const detail = this.messageText().trim();
    if (reason && detail) {
      return `${reason} ${detail}`.slice(0, this.messageTextMaxLength);
    }
    return (reason || detail).slice(0, this.messageTextMaxLength);
  });
  composedLength = computed(() => this.composedText().length);
  detailMaxLength = computed(() => {
    const reason = this.reasons().find((item) => item.id === this.selectedReason())?.text ?? '';
    return Math.max(0, this.messageTextMaxLength - (reason ? reason.length + 1 : 0));
  });
  canSend = computed(() => {
    const plateOk = this.plateValidation().valid;
    const messageLength = this.composedText().length;
    return plateOk && messageLength >= 1 && messageLength <= this.messageTextMaxLength;
  });
  showPlateError = computed(() =>
    this.plateTouched() && this.plateNumber().trim().length > 0 && !this.plateValidation().valid
  );

  constructor() {
    addIcons({ checkmarkCircleOutline });
  }

  ionViewWillEnter() {
    const plate = this.route.snapshot.queryParamMap.get('plate');
    if (plate) {
      this.onPlateInput(plate);
    }
  }

  onPlateInput(value: string | number | null | undefined) {
    const sanitized = String(value ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, this.plateNumberMaxLength);
    this.plateNumber.set(sanitized);
  }

  onSenderNameChange(value: string | null | undefined) {
    this.senderName.set((value ?? '').slice(0, this.senderNameMaxLength));
  }

  clearSenderName() {
    this.senderName.set('');
  }

  selectReason(id: ReasonId) {
    this.selectedReason.set(this.selectedReason() === id ? null : id);
    if (this.messageText().length > this.detailMaxLength()) {
      this.messageText.set(this.messageText().slice(0, this.detailMaxLength()));
    }
  }

  onMessageTextChange(value: string | null | undefined) {
    this.messageText.set((value ?? '').slice(0, this.detailMaxLength()));
  }

  async send() {
    if (!this.canSend() || this.sending()) return;
    this.sending.set(true);

    try {
      await this.messageService.sendMessage({
        plateNumber: this.plateNumber(),
        text: this.composedText(),
        senderName: this.senderName().trim() || undefined,
      });

      const toast = await this.toastController.create({
        message: this.i18n.t('send.success'),
        duration: 2000,
        position: 'top',
        color: 'success',
        icon: 'checkmark-circle-outline',
      });
      await toast.present();

      this.plateNumber.set('');
      this.senderName.set('');
      this.messageText.set('');
      this.selectedReason.set(null);
      this.plateTouched.set(false);
    } catch (e) {
      const rateLimited = e instanceof HttpErrorResponse && e.status === 429;
      const toast = await this.toastController.create({
        message: rateLimited
          ? this.i18n.t('send.rateLimited')
          : this.i18n.t('send.error'),
        duration: rateLimited ? 3200 : 2000,
        position: 'top',
        color: 'danger',
      });
      await toast.present();
    } finally {
      this.sending.set(false);
    }
  }
}
