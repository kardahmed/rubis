# Rubis

Devis, factures et paiements. Outil privé d'un auto-entrepreneur : devis, factures, paiements (virement, chèque, espèces), abonnements annuels des clients et suivi fiscal.

## Lots

| Lot | Écrans | État |
|---|---|---|
| 1 | Connexion, mes informations, clients, catalogue de services | En place |
| 2 | Devis et PDF | En place |
| 3 | Factures et paiements | En place |
| 4 | Abonnements clients et échéances | En place |
| 5 | Mes frais et tableau de bord | En place |
| 6 | Fiscalité : chiffre d'affaires à déclarer, IFU, CASNOS, échéances, journal, export | En place |

## Réglages

Deux variables d'environnement, à poser chez l'hébergeur (et dans `.env.local` en local) :

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Aucune clé ne va dans git : `.env.example` reste vide.

## Base de données

Les tables sont décrites dans `supabase/migrations/`. Chaque table a ses règles RLS : une personne connectée ne voit et ne modifie que ses lignes. Le compte se crée dans Supabase (pas d'inscription dans l'application).

## Design

Charte Rubis, édition Liquid Glass. Les couleurs, la matière et les composants sont dans `src/app/globals.css`, avec les valeurs de la charte en commentaire. Les tableaux, les champs et les tuiles de chiffres restent opaques ; le verre est réservé au grand panneau et aux contrôles.

## Commandes

```bash
npm install
npm run dev     # en local
npm run build   # vérifie que tout compile
npm run lint
```
