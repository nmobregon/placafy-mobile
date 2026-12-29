# Placafy

Mobile-first app. Anyone can send a public message to a license plate. No account required to send or browse.

## Live
- App: https://app.placafy.com
- API: https://api.placafy.com
- Landing: https://placafy.com

## Stack
- Frontend: Ionic 8 + Angular 21 + Capacitor 8
- API: NestJS 11 + PostgreSQL on AWS Amplify
- Hosting: Firebase Hosting

## Current behavior
- Anonymous send with public API key
- Public feed, plate page, plate search, infinite scroll
- Rate limit by hashed IP
- Report a message; hidden after 3 reports
- Push subscription per plate
- Analytics only after consent
- Privacy: https://placafy.com/privacy/
- Terms: https://placafy.com/terms/

## Local
```
# API
cd placafy-api && npm run start:dev

# App
cd placafy-mobile && npm start
```
