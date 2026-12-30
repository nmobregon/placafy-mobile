import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Message, ReportReason, SendMessageData } from '../models/message.model';
import { environment } from '../../environments/environment';
import { I18nService } from '../i18n/i18n.service';

const PAGE_SIZE = 20;

const normalizePlateForCompare = (value: string): string =>
  value.replace(/[^a-z0-9]/gi, '').toUpperCase().trim();

type MessagePageResponse = {
  items: ApiMessage[];
  total: number;
  page: number;
  limit: number;
};

@Injectable({ providedIn: 'root' })
export class MessageService {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly headers = new HttpHeaders({
    'x-api-key': environment.publicApiKey,
  });
  private _messages = signal<Message[]>([]);
  private _plateMessages = signal<Message[]>([]);
  private readonly pendingLoads = new Map<string, Promise<void>>();
  private readonly _loadError = signal(false);
  private readonly _plateLoadError = signal(false);
  private readonly _loading = signal(false);
  private readonly _plateLoading = signal(false);
  private readonly _loadingMore = signal(false);
  private readonly _plateLoadingMore = signal(false);
  private readonly _hasMore = signal(false);
  private readonly _plateHasMore = signal(false);
  private loaded = false;
  private plateLoaded = false;
  private feedPage = 1;
  private platePage = 1;
  private currentQuery = '';
  private currentPlate = '';

  readonly messages = computed(() =>
    [...this._messages()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  );
  readonly plateMessages = this._plateMessages.asReadonly();
  readonly loadError = this._loadError.asReadonly();
  readonly plateLoadError = this._plateLoadError.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly plateLoading = this._plateLoading.asReadonly();
  readonly loadingMore = this._loadingMore.asReadonly();
  readonly plateLoadingMore = this._plateLoadingMore.asReadonly();
  readonly hasMore = this._hasMore.asReadonly();
  readonly plateHasMore = this._plateHasMore.asReadonly();

  constructor() {
    void this.loadMessages().catch(() => undefined);
  }

  loadMessages(plateNumber?: string, query?: string): Promise<void> {
    if (plateNumber) {
      return this.loadPlateMessages(plateNumber, true);
    }
    return this.loadFeed(query ?? this.currentQuery, true);
  }

  loadMoreMessages(plateNumber?: string): Promise<void> {
    if (plateNumber) {
      return this.loadPlateMessages(plateNumber, false);
    }
    return this.loadFeed(this.currentQuery, false);
  }

  getMessagesByPlate(plateNumber: string): Message[] {
    const normalized = normalizePlateForCompare(plateNumber);
    const source =
      this.currentPlate && normalizePlateForCompare(this.currentPlate) === normalized
        ? this._plateMessages()
        : this.messages();
    return source.filter(
      (message) => normalizePlateForCompare(message.plateNumber) === normalized,
    );
  }

  searchMessages(query: string): Message[] {
    if (!query || !query.trim()) return this.messages();
    const normalized = normalizePlateForCompare(query);
    return this.messages().filter((message) =>
      normalizePlateForCompare(message.plateNumber).includes(normalized),
    );
  }

  async sendMessage(data: SendMessageData): Promise<Message> {
    const created = await firstValueFrom(
      this.http.post<ApiMessage>(
        `${this.baseUrl}/messages`,
        {
          plateNumber: data.plateNumber,
          text: data.text,
          senderName: data.senderName,
        },
        { headers: this.headers },
      ),
    );
    const message = mapApiMessage(created);
    this._messages.update((msgs) => [message, ...msgs]);
    if (
      this.currentPlate &&
      normalizePlateForCompare(this.currentPlate) ===
        normalizePlateForCompare(message.plateNumber)
    ) {
      this._plateMessages.update((msgs) => [message, ...msgs]);
    }
    return message;
  }

  async reportMessage(messageId: string, reason: ReportReason): Promise<void> {
    const result = await firstValueFrom(
      this.http.post<{ hidden: boolean }>(
        `${this.baseUrl}/messages/${encodeURIComponent(messageId)}/reports`,
        { reason },
        { headers: this.headers },
      ),
    );
    if (result.hidden) {
      this._messages.update((msgs) => msgs.filter((message) => message.id !== messageId));
      this._plateMessages.update((msgs) =>
        msgs.filter((message) => message.id !== messageId),
      );
    }
  }

  async getRecommendedMessages(limit = 6): Promise<string[]> {
    await new Promise(resolve => setTimeout(resolve, 300));
    const max = Math.max(1, limit);
    const localizedMessages = [
      this.i18n.t('send.recommendedExample1'),
      this.i18n.t('send.recommendedExample2'),
      this.i18n.t('send.recommendedExample3'),
      this.i18n.t('send.recommendedExample4'),
      this.i18n.t('send.recommendedExample5'),
      this.i18n.t('send.recommendedExample6'),
    ];
    return localizedMessages.slice(0, max);
  }

  private loadFeed(query: string, reset: boolean): Promise<void> {
    const nextPage = reset ? 1 : this.feedPage + 1;
    const endpoint = this.buildFeedEndpoint(nextPage, query);
    return this.runLoad('feed', endpoint, reset, async () => {
      const response = await this.fetchPage(endpoint);
      const items = response.items.map(mapApiMessage);
      this.currentQuery = query;
      this.feedPage = response.page;
      this._messages.set(reset ? items : mergeMessages(this._messages(), items));
      this._hasMore.set(this._messages().length < response.total);
      this.loaded = true;
    });
  }

  private loadPlateMessages(plateNumber: string, reset: boolean): Promise<void> {
    const nextPage = reset ? 1 : this.platePage + 1;
    const endpoint = `${this.baseUrl}/messages/plate/${encodeURIComponent(plateNumber)}?page=${nextPage}&limit=${PAGE_SIZE}`;
    if (reset && this.currentPlate !== plateNumber) {
      this._plateMessages.set([]);
      this.plateLoaded = false;
    }
    return this.runLoad('plate', endpoint, reset, async () => {
      const response = await this.fetchPage(endpoint);
      const items = response.items.map(mapApiMessage);
      this.currentPlate = plateNumber;
      this.platePage = response.page;
      this._plateMessages.set(
        reset ? items : mergeMessages(this._plateMessages(), items),
      );
      this._plateHasMore.set(this._plateMessages().length < response.total);
      this.plateLoaded = true;
    });
  }

  private runLoad(
    surface: 'feed' | 'plate',
    endpoint: string,
    reset: boolean,
    loader: () => Promise<void>,
  ): Promise<void> {
    const pending = this.pendingLoads.get(endpoint);
    if (pending) {
      return pending;
    }
    const load = this.executeLoad(surface, reset, loader).finally(() =>
      this.pendingLoads.delete(endpoint),
    );
    this.pendingLoads.set(endpoint, load);
    return load;
  }

  private async executeLoad(
    surface: 'feed' | 'plate',
    reset: boolean,
    loader: () => Promise<void>,
  ): Promise<void> {
    const loading = surface === 'feed' ? this._loading : this._plateLoading;
    const loadingMore =
      surface === 'feed' ? this._loadingMore : this._plateLoadingMore;
    const loadError = surface === 'feed' ? this._loadError : this._plateLoadError;
    const alreadyLoaded = surface === 'feed' ? this.loaded : this.plateLoaded;

    if (reset && !alreadyLoaded) {
      loading.set(true);
    }
    if (!reset) {
      loadingMore.set(true);
    }
    try {
      await loader();
      loadError.set(false);
    } catch (error) {
      loadError.set(true);
      throw error;
    } finally {
      loading.set(false);
      loadingMore.set(false);
    }
  }

  private fetchPage(endpoint: string): Promise<MessagePageResponse> {
    return firstValueFrom(
      this.http.get<MessagePageResponse>(endpoint, { headers: this.headers }),
    );
  }

  private buildFeedEndpoint(page: number, query: string): string {
    let params = new HttpParams()
      .set('page', String(page))
      .set('limit', String(PAGE_SIZE));
    const normalized = normalizePlateForCompare(query);
    if (normalized) {
      params = params.set('q', normalized);
    }
    return `${this.baseUrl}/messages?${params.toString()}`;
  }
}

type ApiMessage = {
  id: string;
  plateNumber: string;
  text: string;
  senderName: string;
  createdAt: string;
};

const mapApiMessage = (message: ApiMessage): Message => ({
  ...message,
  createdAt: new Date(message.createdAt),
});

const mergeMessages = (current: Message[], incoming: Message[]): Message[] => {
  const seen = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !seen.has(message.id))];
};
