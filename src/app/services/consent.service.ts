import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'placafy.analyticsConsent';

export type ConsentChoice = 'accepted' | 'rejected';

@Injectable({ providedIn: 'root' })
export class ConsentService {
  private readonly choiceSignal = signal<ConsentChoice | null>(this.readStored());

  readonly choice = this.choiceSignal.asReadonly();
  readonly needsPrompt = () => this.choiceSignal() === null;

  accept(): void {
    this.persist('accepted');
  }

  reject(): void {
    this.persist('rejected');
  }

  allowsAnalytics(): boolean {
    return this.choiceSignal() === 'accepted';
  }

  private persist(choice: ConsentChoice): void {
    localStorage.setItem(STORAGE_KEY, choice);
    this.choiceSignal.set(choice);
  }

  private readStored(): ConsentChoice | null {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'accepted' || stored === 'rejected' ? stored : null;
  }
}
