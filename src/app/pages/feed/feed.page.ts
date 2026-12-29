import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonContent,
  IonRefresher, IonRefresherContent,
  IonSelect, IonSelectOption, IonButton, IonIcon,
  IonInfiniteScroll, IonInfiniteScrollContent,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { shareSocialOutline } from 'ionicons/icons';
import { MessageService } from '../../services/message.service';
import { AutoRefresh } from '../../services/auto-refresh';
import { MessageCardComponent } from '../../components/message-card/message-card.component';
import { I18nService, SupportedLocale } from '../../i18n/i18n.service';
import { SocialShareService } from '../../services/social-share.service';
import { PlateValidationService } from '../../services/plate-validation.service';

@Component({
  selector: 'app-feed',
  imports: [
    FormsModule,
    IonHeader, IonToolbar, IonContent,
    IonRefresher, IonRefresherContent,
    IonSelect, IonSelectOption, IonButton, IonIcon,
    IonInfiniteScroll, IonInfiniteScrollContent,
    MessageCardComponent,
  ],
  templateUrl: 'feed.page.html',
  styleUrls: ['feed.page.scss'],
})
export class FeedPage {
  private messageService = inject(MessageService);
  private router = inject(Router);
  private socialShare = inject(SocialShareService);
  protected i18n = inject(I18nService);
  protected plateService = inject(PlateValidationService);
  private readonly autoRefresh = new AutoRefresh(() => this.refreshAllMessages());
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  plateQuery = signal('');
  searchQuery = signal('');
  languageOptions: ReadonlyArray<{ value: SupportedLocale; flag: string; label: string }> = [
    { value: 'en', flag: '🇺🇸', label: 'English' },
    { value: 'es', flag: '🇪🇸', label: 'Español' },
    { value: 'fr', flag: '🇫🇷', label: 'Français' },
    { value: 'de', flag: '🇩🇪', label: 'Deutsch' },
    { value: 'it', flag: '🇮🇹', label: 'Italiano' },
    { value: 'pt', flag: '🇵🇹', label: 'Português' },
  ];

  constructor() {
    addIcons({ shareSocialOutline });
    this.autoRefresh.start();
  }

  ionViewWillEnter() {
    void this.refreshAllMessages();
    this.autoRefresh.start();
  }

  ionViewDidLeave() {
    this.autoRefresh.stop();
  }

  ngOnDestroy() {
    this.autoRefresh.stop();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  filteredMessages = computed(() => this.messageService.messages());
  readonly hasMore = this.messageService.hasMore;
  canContinue = computed(() => this.plateService.validate(this.plateQuery()).valid);

  onPlateInput(value: string | number | null | undefined) {
    const sanitized = String(value ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 14);
    this.plateQuery.set(sanitized);
    this.searchQuery.set(sanitized);
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      void this.messageService.loadMessages(undefined, sanitized).catch(() => undefined);
    }, 280);
  }

  continueToSend() {
    if (!this.canContinue()) {
      return;
    }
    void this.router.navigate(['/tabs/send'], {
      queryParams: { plate: this.plateQuery() },
    });
  }

  goToTypedPlate() {
    if (!this.canContinue()) {
      return;
    }
    this.goToPlate(this.plateQuery());
  }

  onInfinite(event: CustomEvent) {
    void this.messageService.loadMoreMessages().finally(() => {
      (event.target as HTMLIonInfiniteScrollElement).complete();
    });
  }

  onRefresh(event: CustomEvent) {
    void this.refreshAllMessages().finally(() => {
      (event.target as HTMLIonRefresherElement).complete();
    });
  }

  goToPlate(plateNumber: string) {
    this.router.navigate(['/plate', plateNumber]);
  }

  async onLanguageChange(event: CustomEvent) {
    await this.i18n.setLocale(event.detail.value as SupportedLocale);
  }

  selectedLanguageFlag(): string {
    const locale = this.i18n.locale();
    const selected = this.languageOptions.find(option => option.value === locale);
    return selected?.flag ?? '🌐';
  }

  async shareApp() {
    await this.socialShare.share({
      title: this.i18n.t('share.appTitle'),
      description: this.i18n.t('share.appDescription'),
      url: this.socialShare.appUrl(),
    });
  }

  readonly loadError = this.messageService.loadError;
  readonly loading = this.messageService.loading;

  retryLoad(): void {
    void this.refreshAllMessages();
  }

  private refreshAllMessages(): Promise<void> {
    return this.messageService
      .loadMessages(undefined, this.searchQuery())
      .catch(() => undefined);
  }
}
