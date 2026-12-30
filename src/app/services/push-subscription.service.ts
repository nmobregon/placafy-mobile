import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { PushNotifications, Token } from '@capacitor/push-notifications';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import { environment } from '../../environments/environment';
import { getFirebaseApp } from './firebase-init';

const normalizePlateState = (plateNumber: string): string =>
  plateNumber.replace(/[^a-z0-9]/gi, '').toUpperCase();

@Injectable({ providedIn: 'root' })
export class PushSubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly headers = new HttpHeaders({
    'x-api-key': environment.publicApiKey,
  });
  private readonly tokenStorageKey = 'placafy:fcm-token';
  private readonly plateStatePrefix = 'placafy:plate-subscribed:';
  private webForegroundListenerAttached = false;

  async subscribeToPlate(plateNumber: string): Promise<void> {
    const token = await this.getOrCreateDeviceToken();
    const normalizedPlate = normalizePlateState(plateNumber);

    await firstValueFrom(
      this.http.post(
        `${this.baseUrl}/push-subscriptions`,
        { plateNumber: normalizedPlate, fcmToken: token },
        { headers: this.headers },
      ),
    );

    this.rememberPlateSubscription(normalizedPlate);
  }

  async unsubscribeFromPlate(plateNumber: string): Promise<void> {
    const token = localStorage.getItem(this.tokenStorageKey)?.trim();
    const normalizedPlate = normalizePlateState(plateNumber);
    if (!token) {
      this.forgetPlateSubscription(plateNumber);
      return;
    }

    await firstValueFrom(
      this.http.delete(`${this.baseUrl}/push-subscriptions`, {
        headers: this.headers,
        body: { plateNumber: normalizedPlate, fcmToken: token },
      }),
    );

    this.forgetPlateSubscription(plateNumber);
  }

  isSubscribedLocally(plateNumber: string): boolean {
    const normalizedPlate = normalizePlateState(plateNumber);
    if (localStorage.getItem(this.getPlateStateKey(normalizedPlate)) === '1') {
      return true;
    }

    const legacyKey = this.findLegacyPlateStateKey(normalizedPlate);
    if (legacyKey && localStorage.getItem(legacyKey) === '1') {
      this.rememberPlateSubscription(normalizedPlate);
      localStorage.removeItem(legacyKey);
      return true;
    }

    return false;
  }

  /**
   * Web/PWA: FCM does not auto-show notifications while the tab is in the foreground.
   * Call once at app startup (native uses Capacitor push instead).
   */
  initWebForegroundListener(): void {
    if (Capacitor.isNativePlatform() || this.webForegroundListenerAttached) {
      return;
    }
    if (typeof window === 'undefined') {
      return;
    }
    this.webForegroundListenerAttached = true;
    try {
      const app = getFirebaseApp();
      const messaging = getMessaging(app);
      onMessage(messaging, (payload) => {
        console.log('[push] Foreground FCM payload:', payload);
        if (Notification.permission !== 'granted') {
          return;
        }
        const title = payload.notification?.title ?? 'Placafy';
        const body = payload.notification?.body ?? '';
        const tag = String(payload.data?.['messageId'] ?? '');
        new Notification(title, {
          body,
          icon: `${window.location.origin}/assets/icon.png`,
          tag: tag || undefined,
        });
      });
    } catch (error) {
      this.webForegroundListenerAttached = false;
      console.warn('[push] Foreground listener not started:', error);
    }
  }

  private getPlateStateKey(plateNumber: string): string {
    return `${this.plateStatePrefix}${plateNumber}`;
  }

  private rememberPlateSubscription(normalizedPlate: string): void {
    localStorage.setItem(this.getPlateStateKey(normalizedPlate), '1');
  }

  private forgetPlateSubscription(plateNumber: string): void {
    const normalizedPlate = normalizePlateState(plateNumber);
    localStorage.removeItem(this.getPlateStateKey(normalizedPlate));
    const legacyKey = this.findLegacyPlateStateKey(normalizedPlate);
    if (legacyKey) {
      localStorage.removeItem(legacyKey);
    }
  }

  private findLegacyPlateStateKey(normalizedPlate: string): string | null {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(this.plateStatePrefix)) {
        continue;
      }
      const storedPlate = key.slice(this.plateStatePrefix.length);
      if (
        storedPlate !== normalizedPlate &&
        normalizePlateState(storedPlate) === normalizedPlate
      ) {
        return key;
      }
    }
    return null;
  }

  private async getOrCreateDeviceToken(): Promise<string> {
    const cached = localStorage.getItem(this.tokenStorageKey)?.trim();
    if (cached) {
      return cached;
    }

    if (!Capacitor.isNativePlatform()) {
      const webToken = await this.getOrCreateWebToken();
      localStorage.setItem(this.tokenStorageKey, webToken);
      return webToken;
    }

    const permission = await PushNotifications.requestPermissions();
    console.log('[push] Native permission result:', permission);
    if (permission.receive !== 'granted') {
      throw new Error('Notification permission not granted');
    }

    const token = await this.registerAndWaitToken();
    localStorage.setItem(this.tokenStorageKey, token);
    return token;
  }

  private async registerAndWaitToken(): Promise<string> {
    return new Promise<string>(async (resolve, reject) => {
      const timeoutId = setTimeout(() => {
        void registrationSub.remove();
        void errorSub.remove();
        reject(new Error('Timed out waiting for push token registration'));
      }, 10000);

      const registrationSub = await PushNotifications.addListener(
        'registration',
        (token: Token) => {
          console.log('[push] Registration success.');
          clearTimeout(timeoutId);
          void registrationSub.remove();
          void errorSub.remove();
          resolve(token.value);
        },
      );

      const errorSub = await PushNotifications.addListener(
        'registrationError',
        (error) => {
          console.error('[push] Registration error:', error);
          clearTimeout(timeoutId);
          void registrationSub.remove();
          void errorSub.remove();
          reject(new Error(error.error));
        },
      );

      console.log('[push] Calling PushNotifications.register()');
      await PushNotifications.register();
    });
  }

  private async requestBrowserPermission(): Promise<void> {
    if (typeof Notification === 'undefined') {
      throw new Error('Browser notifications are not supported on this platform.');
    }

    if (Notification.permission === 'granted') {
      console.log('[push] Browser permission already granted.');
      return;
    }

    const result = await Notification.requestPermission();
    console.log('[push] Browser permission result:', result);
    if (result !== 'granted') {
      throw new Error('Browser notification permission not granted.');
    }
  }

  private async getOrCreateWebToken(): Promise<string> {
    await this.requestBrowserPermission();

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Web push is not supported by this browser.');
    }

    const vapidKey = environment.firebase.webPushVapidKey?.trim();
    if (!vapidKey) {
      throw new Error('Missing web push VAPID key configuration.');
    }

    const app = getFirebaseApp();
    const messaging = getMessaging(app);
    const serviceWorkerRegistration =
      await this.registerAndActivateFirebaseMessagingWorker();
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration,
    });

    if (!token) {
      throw new Error('Unable to generate web push token.');
    }

    console.log('[push] Web token generated.');
    return token;
  }

  /**
   * Do not use `navigator.serviceWorker.ready` here: on the PWA build it often resolves
   * to Angular's `ngsw-worker.js`, not `firebase-messaging-sw.js`, which breaks push.
   */
  private async registerAndActivateFirebaseMessagingWorker(): Promise<ServiceWorkerRegistration> {
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    if (reg.active) {
      return reg;
    }
    const worker = reg.installing ?? reg.waiting;
    if (!worker) {
      if (reg.active) {
        return reg;
      }
      throw new Error('Firebase messaging service worker did not start installing.');
    }
    if (worker.state === 'activated') {
      return reg;
    }
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        reject(new Error('Firebase messaging service worker activation timed out.'));
      }, 20000);
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') {
          window.clearTimeout(timeoutId);
          resolve();
        }
        if (worker.state === 'redundant') {
          window.clearTimeout(timeoutId);
          reject(new Error('Firebase messaging service worker became redundant.'));
        }
      });
    });
    return reg;
  }
}
