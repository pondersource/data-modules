import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * taskContext: JSONLD Context for task
 * =============================================================================
 */
export const taskContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Action: {
    "@id": "https://schema.org/Action",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "https://schema.org/name",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      description: {
        "@id": "https://schema.org/description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      actionStatus: {
        "@id": "https://schema.org/actionStatus",
        "@isCollection": true,
      },
      status: {
        "@id": "http://www.w3.org/2002/12/cal/ical#status",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      priority: {
        "@id": "http://www.w3.org/2002/12/cal/ical#priority",
        "@type": "http://www.w3.org/2001/XMLSchema#integer",
      },
      dueDate: {
        "@id": "http://www.w3.org/2002/12/cal/ical#due",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      completedAt: {
        "@id": "http://www.w3.org/2002/12/cal/ical#completed",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
    },
  },
  Vtodo: {
    "@id": "http://www.w3.org/2002/12/cal/ical#Vtodo",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "https://schema.org/name",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      description: {
        "@id": "https://schema.org/description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      actionStatus: {
        "@id": "https://schema.org/actionStatus",
        "@isCollection": true,
      },
      status: {
        "@id": "http://www.w3.org/2002/12/cal/ical#status",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      priority: {
        "@id": "http://www.w3.org/2002/12/cal/ical#priority",
        "@type": "http://www.w3.org/2001/XMLSchema#integer",
      },
      dueDate: {
        "@id": "http://www.w3.org/2002/12/cal/ical#due",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      completedAt: {
        "@id": "http://www.w3.org/2002/12/cal/ical#completed",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
    },
  },
  title: {
    "@id": "https://schema.org/name",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  description: {
    "@id": "https://schema.org/description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  actionStatus: {
    "@id": "https://schema.org/actionStatus",
    "@isCollection": true,
  },
  PotentialActionStatus: "https://schema.org/PotentialActionStatus",
  CompletedActionStatus: "https://schema.org/CompletedActionStatus",
  status: {
    "@id": "http://www.w3.org/2002/12/cal/ical#status",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  priority: {
    "@id": "http://www.w3.org/2002/12/cal/ical#priority",
    "@type": "http://www.w3.org/2001/XMLSchema#integer",
  },
  dueDate: {
    "@id": "http://www.w3.org/2002/12/cal/ical#due",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  completedAt: {
    "@id": "http://www.w3.org/2002/12/cal/ical#completed",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
};
