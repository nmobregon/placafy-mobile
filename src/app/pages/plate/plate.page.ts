import { Component, inject, computed, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Subscription } from 'rxjs';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonBackButton, IonButtons, IonFab, IonFabButton, IonText, IonButton, IonIcon,
  IonInfiniteScroll, IonInfiniteScrollContent,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, closeOutline, notificationsOutline, shareSocialOutline } from 'ionicons/icons';
import { MessageService } from '../../services/message.service';
import { AutoRefresh } from '../../services/auto-refresh';
import { MessageCardComponent } from '../../components/message-card/message-card.component';
import { PlateBadgeComponent } from '../../components/plate-badge/plate-badge.component';
import { I18nService } from '../../i18n/i18n.service';
import { PushSubscriptionService } from '../../services/push-subscription.service';
import { SocialShareService } from '../../services/social-share.service';

@Component({
  selector: 'app-plate',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonBackButton, IonButtons, IonFab, IonFabButton, IonText, IonButton, IonIcon,
    IonInfiniteScroll, IonInfiniteScrollContent,
    MessageCardComponent, PlateBadgeComponent,
  ],
  templateUrl: 'plate.page.html',
  styleUrls: ['plate.page.scss'],
})
export class PlatePage {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private messageService = inject(MessageService);
  private pushSubscriptionService = inject(PushSubscriptionService);
  private socialShare = inject(SocialShareService);
  protected i18n = inject(I18nService);
  private routeSubscription: Subscription | null = null;
  private readonly autoRefresh = new AutoRefresh(() => this.messageService.loadMessages(this.plateNumber()));
  isPushSubscribed = signal(false);
  isSubscriptionBusy = signal(false);
  subscriptionError = signal('');

  plateNumber = toSignal(
    this.route.paramMap.pipe(map(params => params.get('plateNumber') ?? '')),
    { initialValue: '' }
  );

  plateMessages = computed(() => this.messageService.plateMessages());
  readonly plateHasMore = this.messageService.plateHasMore;

  constructor() {
    addIcons({ notificationsOutline, addOutline, closeOutline, shareSocialOutline });
    this.routeSubscription = this.route.paramMap.subscribe((params) => {
      const plateNumber = params.get('plateNumber') ?? '';
      void this.messageService.loadMessages(plateNumber).catch(() => undefined);
      this.isPushSubscribed.set(
        this.pushSubscriptionService.isSubscribedLocally(plateNumber),
      );
    });

    this.autoRefresh.start();
  }

  ionViewWillEnter() {
    this.autoRefresh.start();
  }

  ionViewDidLeave() {
    this.autoRefresh.stop();
  }

  ngOnDestroy() {
    this.autoRefresh.stop();
    this.routeSubscription?.unsubscribe();
    this.routeSubscription = null;
  }

  sendToPlate() {
    this.router.navigate(['/tabs/send'], {
      queryParams: { plate: this.plateNumber() },
    });
  }

  readonly loadError = this.messageService.loadError;
  readonly loading = this.messageService.loading;

  retryLoad(): void {
    void this.messageService.loadMessages(this.plateNumber()).catch(() => undefined);
  }

  onInfinite(event: CustomEvent) {
    void this.messageService.loadMoreMessages(this.plateNumber()).finally(() => {
      (event.target as HTMLIonInfiniteScrollElement).complete();
    });
  }

  goToPlate(plateNumber: string) {
    this.router.navigate(['/plate', plateNumber]);
  }

  goToProfile() {
    this.router.navigate(['/tabs/profile']);
  }

  async togglePushSubscription(): Promise<void> {
    if (this.isSubscriptionBusy()) {
      return;
    }

    const plate = this.plateNumber();
    if (!plate) {
      return;
    }

    this.subscriptionError.set('');
    this.isSubscriptionBusy.set(true);
    try {
      if (this.isPushSubscribed()) {
        await this.pushSubscriptionService.unsubscribeFromPlate(plate);
        this.isPushSubscribed.set(false);
      } else {
        await this.pushSubscriptionService.subscribeToPlate(plate);
        this.isPushSubscribed.set(true);
      }
    } catch (error) {
      console.error('[push] togglePushSubscription failed:', error);
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : 'Unable to update notification subscription.';
      this.subscriptionError.set(message);
    } finally {
      this.isSubscriptionBusy.set(false);
    }
  }

  async sharePlate() {
    const plate = this.plateNumber();
    if (!plate) {
      return;
    }

    await this.socialShare.share({
      title: this.i18n.t('share.plateTitle', { plate }),
      description: this.i18n.t('share.plateDescription', { plate }),
      url: this.socialShare.plateUrl(plate),
    });
  }
}
