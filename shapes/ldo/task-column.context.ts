import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * taskColumnContext: JSONLD Context for task-column
 * =============================================================================
 */
export const taskColumnContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Tracker: {
    "@id": "http://www.w3.org/2005/01/wf/flow#Tracker",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://purl.org/dc/terms/title",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      created: {
        "@id": "http://purl.org/dc/terms/created",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      initialState: {
        "@id": "http://www.w3.org/2005/01/wf/flow#initialState",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      cards: {
        "@id": "http://www.w3.org/2005/01/wf/flow#issue",
        "@type": "@id",
        "@isCollection": true,
      },
    },
  },
  title: {
    "@id": "http://purl.org/dc/terms/title",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  created: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  initialState: {
    "@id": "http://www.w3.org/2005/01/wf/flow#initialState",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  cards: {
    "@id": "http://www.w3.org/2005/01/wf/flow#issue",
    "@type": "@id",
    "@isCollection": true,
  },
  Vtodo: {
    "@id": "http://www.w3.org/2002/12/cal/ical#Vtodo",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://www.w3.org/2002/12/cal/ical#summary",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      description: {
        "@id": "http://www.w3.org/2002/12/cal/ical#description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      status: {
        "@id": "http://www.w3.org/2002/12/cal/ical#status",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      dueDate: {
        "@id": "http://www.w3.org/2002/12/cal/ical#due",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      created: {
        "@id": "http://purl.org/dc/terms/created",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      modified: {
        "@id": "http://www.w3.org/2002/12/cal/ical#lastModified",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
    },
  },
  title2: {
    "@id": "http://www.w3.org/2002/12/cal/ical#summary",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  description: {
    "@id": "http://www.w3.org/2002/12/cal/ical#description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  status: {
    "@id": "http://www.w3.org/2002/12/cal/ical#status",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  dueDate: {
    "@id": "http://www.w3.org/2002/12/cal/ical#due",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  modified: {
    "@id": "http://www.w3.org/2002/12/cal/ical#lastModified",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
};
