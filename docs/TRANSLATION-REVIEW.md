# Translation review

English (`src/locales/en.json`) is the source. German, French, Spanish, Italian and Dutch were machine-translated by an AI model and **have not been reviewed by a native speaker**. Please have each language read by a fluent reviewer, ideally someone who knows carbon accounting, before real customers use it.

What the automated tests already guarantee (`npm test`, `src/locales/locales.test.ts`):

- every language has exactly the keys English has;
- every `{{placeholder}}` is kept;
- the legal templates keep their `[PLACEHOLDERS]`;
- English never claims certification or compliance (the translations were told to keep the negations; check this by eye).

Plural forms: French, Spanish and Italian also carry `_many` variants (CLDR uses them for very large numbers); they copy `_other`.

## Choices a reviewer should check

| Language | Point to check |
|---|---|
| all | `app.targets.statement`, `report.targetText`: the `{{scopes}}` value is inserted into a sentence ("Scopes 1 and 2" / "1+2"); check the grammar reads well. |
| all | `app.settings.deleteWord` is the word a user types to delete an account without an email (demo visitors). It is compared exactly as shown in the dialog. |
| all | Legal templates: GDPR article citations were rendered in national style (e.g. "Art. 6 Abs. 1 lit. b DSGVO"). A lawyer must review the legal pages anyway. |
| de | Roles: Inhaber (owner), Bearbeiter (editor), Leser (viewer). "Inhaber" may read as a legal owner. Formal "Sie". "Alles aus Ein Standort" in pricing is awkward. |
| fr | `common.undo` and `common.cancel` are both "Annuler" (they never appear together). Imprint = "Mentions légales", evidence = "Justificatif", room-nights = "nuitées". `legal.templateNotice` says "[CROCHETS]". |
| es | Spain Spanish with "tú". Site = "sede", dashboard = "panel", Scope = "Alcance". Gender agreement in "{{name}} eliminada" assumes a site. Imprint = "Aviso legal". |
| it | "tu". Short labels keep "Location-based"/"Market-based"; methodology explains them once. Imprint = "Note legali". `common.undo` = "Annulla modifica". |
| nl | "je/jij". Imprint = "Colofon"; `legal.templateNotice` says "[HAAKJES]". "Elk getal noemt zijn bron." for the tagline. |

## How to change a translation

Edit the language file in `src/locales/`, then run `npm test`. Adding a language means adding one file there and its code to `LANGS` in `src/i18n.ts`.
