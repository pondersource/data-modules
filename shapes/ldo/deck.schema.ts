import type { Schema } from "shexj";

/**
 * =============================================================================
 * deckSchema: ShexJ Schema for deck
 * =============================================================================
 */
export const deckSchema: Schema = {
  type: "Schema",
  shapes: [
    {
      id: "https://pondersource.github.io/data-modules/shapes/shex/deck.shex#Deck",
      type: "ShapeDecl",
      shapeExpr: {
        type: "Shape",
        expression: {
          type: "EachOf",
          expressions: [
            {
              type: "TripleConstraint",
              predicate: "http://www.w3.org/1999/02/22-rdf-syntax-ns#type",
              valueExpr: {
                type: "NodeConstraint",
                values: ["https://solid-memo.com/ns/vocab/v1.ttl#Deck"],
              },
            },
            {
              type: "TripleConstraint",
              predicate: "http://www.w3.org/1999/02/22-rdf-syntax-ns#type",
              valueExpr: {
                type: "NodeConstraint",
                values: ["http://www.w3.org/ns/dcat#Dataset"],
              },
            },
            {
              type: "TripleConstraint",
              predicate: "http://purl.org/dc/terms/title",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 1,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "title",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "http://purl.org/dc/terms/description",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 1,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "description",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate:
                "https://solid-memo.com/ns/vocab/v1.ttl#studyDirection",
              valueExpr: {
                type: "NodeConstraint",
                values: [
                  "https://solid-memo.com/ns/vocab/v1.ttl#frontToBack",
                  "https://solid-memo.com/ns/vocab/v1.ttl#backToFront",
                  "https://solid-memo.com/ns/vocab/v1.ttl#bidirectional",
                ],
              },
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "studyDirection",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "http://purl.org/dc/terms/created",
              valueExpr: {
                type: "NodeConstraint",
                datatype: "http://www.w3.org/2001/XMLSchema#dateTime",
              },
              min: 0,
              max: 1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "createdAt",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "http://purl.org/dc/terms/modified",
              valueExpr: {
                type: "NodeConstraint",
                datatype: "http://www.w3.org/2001/XMLSchema#dateTime",
              },
              min: 0,
              max: 1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "updatedAt",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
              valueExpr: {
                type: "NodeConstraint",
                datatype: "http://www.w3.org/2001/XMLSchema#integer",
                mininclusive: 6,
                maxinclusive: 6,
              },
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "formatVersion",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#cardsDocument",
              valueExpr: {
                type: "NodeConstraint",
                nodeKind: "iri",
              },
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "cards",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate:
                "https://solid-memo.com/ns/vocab/v1.ttl#reviewsDocument",
              valueExpr: {
                type: "NodeConstraint",
                nodeKind: "iri",
              },
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "reviews",
                  },
                },
              ],
            },
          ],
        },
        extra: ["http://www.w3.org/1999/02/22-rdf-syntax-ns#type"],
      },
    },
  ],
};
