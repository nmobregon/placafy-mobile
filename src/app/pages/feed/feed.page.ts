import { Component, inject, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonSearchbar, IonRefresher, IonRefresherContent, IonText,
  IonFab, IonFabButton, IonSelect, IonSelectOption, IonButton, IonIcon,
  IonInfiniteScroll, IonInfiniteScrollContent,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { shareSocialOutline } from 'ionicons/icons';
import { MessageService } from '../../services/message.service';
import { AutoRefresh } from '../../services/auto-refresh';
import { MessageCardComponent } from '../../components/message-card/message-card.component';
import { I18nService, SupportedLocale } from '../../i18n/i18n.service';
import { SocialShareService } from '../../services/social-share.service';

@Component({
  selector: 'app-feed',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonSearchbar, IonRefresher, IonRefresherContent, IonText,
    IonFab, IonFabButton, IonSelect, IonSelectOption, IonButton, IonIcon,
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
  private readonly autoRefresh = new AutoRefresh(() => this.refreshAllMessages());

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
  }

  filteredMessages = computed(() => this.messageService.messages());
  readonly hasMore = this.messageService.hasMore;

  onSearch(event: CustomEvent) {
    const query = (event.detail.value ?? '').trim();
    this.searchQuery.set(query);
    void this.messageService.loadMessages(undefined, query).catch(() => undefined);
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

  goToSend() {
    this.router.navigate(['/tabs/send']);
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
