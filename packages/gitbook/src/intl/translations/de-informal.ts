import { de } from './de';
import type { TranslationLanguage } from './types';

// German addressing the reader with "du"; only the strings that use "Sie" in `de` are overridden.
export const de_informal: TranslationLanguage = {
    ...de,
    search_ask_description: 'Finde die Antwort mit ${1}',
    search_ask_no_answer:
        'Es konnte keine Antwort auf deine Frage gefunden werden. Versuche, sie umzuformulieren oder genauer zu sein.',
    search_ask_error: 'Etwas ist schief gelaufen. Bitte versuche es später noch einmal.',
    was_this_helpful_comment: 'Möchtest du etwas hinzufügen?',
    cookies_prompt:
        'Diese Website verwendet Cookies, um ihre Dienste bereitzustellen und den Datenverkehr zu analysieren. Durch die Nutzung dieser Website akzeptierst du die ${1}.',
    notfound_link:
        'Möglicherweise musst du dich anmelden, um diese Seite anzuzeigen, oder sie existiert nicht mehr.',
    notfound_adaptive_title: 'Melde dich an, um diese Seite anzuzeigen',
    notfound_adaptive:
        'Für diese Seite ist möglicherweise eine Anmeldung erforderlich. Wenn du einem Link gefolgt bist, prüfe, ob er korrekt ist.',
    notfound_adaptive_no_access_title: 'Du hast möglicherweise keinen Zugriff auf diese Seite',
    notfound_adaptive_no_access:
        'Diese Seite existiert möglicherweise nicht, oder dein Konto hat keinen Zugriff darauf. Wenn du einem Link gefolgt bist, prüfe, ob er korrekt ist.',
    notfound_suggestions_title: 'Vielleicht suchst du nach',
    unexpected_error:
        'Entschuldigung, ein unerwarteter Fehler ist aufgetreten. Bitte versuche es später erneut.',
    ai_chat_assistant_description: 'Ich helfe dir bei der Dokumentation.',
    ai_chat_waiting: 'Warte auf deine Antwort…',
    ai_chat_context_title: 'Basierend auf deinem Kontext',
    ai_chat_context_description:
        'Der Assistent verwendet KI und deinen Kontext, um Antworten zu generieren und Aktionen durchzuführen.',
    ai_chat_context_pages_youve_read: 'Die Seite, auf der du dich gerade befindest',
    ai_chat_context_info_provided_by_the_site:
        'Von der Website bereitgestellte Informationen über dich',
    ai_chat_context_previous_messages: 'Nachrichten in deinem Gespräch',
    ai_chat_context_sensitive_info: 'Teile keine sensiblen persönlichen Daten',
    ai_chat_suggested_questions_example: 'Kannst du ein Beispiel geben?',
    form_other_prompt: 'Gib deine Antwort ein...',
    auth_consent_request: '${1} möchte in deinem Namen auf ${2} zugreifen.',
    auth_unverified_description:
        'Genehmige nur, wenn du diese Anwendung kennst und ihr den Zugriff auf ${1} zutraust.',
    auth_expired_description: 'Bitte starte die Anmeldung erneut in der Anwendung.',
    auth_error_invalid_request: 'Ungültige Anfrage. Bitte starte erneut in der Anwendung.',
    auth_error_failed:
        'Die Autorisierung konnte nicht abgeschlossen werden. Die Anfrage ist möglicherweise abgelaufen — bitte starte erneut in der Anwendung.',
};
