import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * eventContext: JSONLD Context for event
 * =============================================================================
 */
export const eventContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Vevent: {
    "@id": "http://www.w3.org/2002/12/cal/ical#Vevent",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      uid: {
        "@id": "http://www.w3.org/2002/12/cal/ical#uid",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      title: {
        "@id": "http://www.w3.org/2002/12/cal/ical#summary",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      description: {
        "@id": "http://www.w3.org/2002/12/cal/ical#description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      location: {
        "@id": "http://www.w3.org/2002/12/cal/ical#location",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      duration: {
        "@id": "http://www.w3.org/2002/12/cal/ical#duration",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      start: {
        "@id": "http://www.w3.org/2002/12/cal/ical#dtstart",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      end: {
        "@id": "http://www.w3.org/2002/12/cal/ical#dtend",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      recurrenceId: {
        "@id": "http://www.w3.org/2002/12/cal/ical#recurrenceId",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      startTimezone: {
        "@id": "https://pondersource.com/ns/calendar/startTimezone",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      endTimezone: {
        "@id": "https://pondersource.com/ns/calendar/endTimezone",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      recurrenceIdTimezone: {
        "@id": "https://pondersource.com/ns/calendar/recurrenceIdTimezone",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      rules: {
        "@id": "http://www.w3.org/2002/12/cal/ical#rrule",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
        "@isCollection": true,
      },
      recurrence: {
        "@id": "https://pondersource.com/ns/calendar/recurrence",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      sources: {
        "@id": "https://pondersource.com/ns/calendar/sources",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
    },
  },
  uid: {
    "@id": "http://www.w3.org/2002/12/cal/ical#uid",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  title: {
    "@id": "http://www.w3.org/2002/12/cal/ical#summary",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  description: {
    "@id": "http://www.w3.org/2002/12/cal/ical#description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  location: {
    "@id": "http://www.w3.org/2002/12/cal/ical#location",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  duration: {
    "@id": "http://www.w3.org/2002/12/cal/ical#duration",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  start: {
    "@id": "http://www.w3.org/2002/12/cal/ical#dtstart",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  end: {
    "@id": "http://www.w3.org/2002/12/cal/ical#dtend",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  recurrenceId: {
    "@id": "http://www.w3.org/2002/12/cal/ical#recurrenceId",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  startTimezone: {
    "@id": "https://pondersource.com/ns/calendar/startTimezone",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  endTimezone: {
    "@id": "https://pondersource.com/ns/calendar/endTimezone",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  recurrenceIdTimezone: {
    "@id": "https://pondersource.com/ns/calendar/recurrenceIdTimezone",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  rules: {
    "@id": "http://www.w3.org/2002/12/cal/ical#rrule",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
    "@isCollection": true,
  },
  recurrence: {
    "@id": "https://pondersource.com/ns/calendar/recurrence",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  sources: {
    "@id": "https://pondersource.com/ns/calendar/sources",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
};
