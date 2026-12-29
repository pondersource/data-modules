import type { Schema } from "shexj";

/**
 * =============================================================================
 * cardSchema: ShexJ Schema for card
 * =============================================================================
 */
export const cardSchema: Schema = {
  type: "Schema",
  shapes: [
    {
      id: "https://pondersource.github.io/data-modules/shapes/shex/card.shex#Card",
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
                values: ["https://solid-memo.com/ns/vocab/v1.ttl#Card"],
              },
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#front",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 0,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "front",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#back",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 0,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "back",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#frontImage",
              valueExpr: {
                type: "NodeConstraint",
                nodeKind: "iri",
              },
              min: 0,
              max: 1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "frontImage",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#backImage",
              valueExpr: {
                type: "NodeConstraint",
                nodeKind: "iri",
              },
              min: 0,
              max: 1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "backImage",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#frontNote",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 0,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "frontNote",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#backNote",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 0,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "backNote",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#frontLabel",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 0,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "frontLabel",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#backLabel",
              valueExpr: {
                type: "NodeConstraint",
                datatype:
                  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
              },
              min: 0,
              max: -1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "backLabel",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#textFormat",
              valueExpr: {
                type: "NodeConstraint",
                values: [
                  "https://solid-memo.com/ns/vocab/v1.ttl#plainText",
                  "https://solid-memo.com/ns/vocab/v1.ttl#markdown",
                ],
              },
              min: 0,
              max: 1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "textFormat",
                  },
                },
              ],
            },
            {
              type: "TripleConstraint",
              predicate: "http://www.w3.org/2002/07/owl#deprecated",
              valueExpr: {
                type: "NodeConstraint",
                datatype: "http://www.w3.org/2001/XMLSchema#boolean",
              },
              min: 0,
              max: 1,
              annotations: [
                {
                  type: "Annotation",
                  predicate: "http://www.w3.org/2000/01/rdf-schema#label",
                  object: {
                    value: "retired",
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
              predicate: "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
              valueExpr: {
                type: "NodeConstraint",
                datatype: "http://www.w3.org/2001/XMLSchema#integer",
                mininclusive: 7,
                maxinclusive: 7,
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
          ],
        },
        extra: ["http://www.w3.org/1999/02/22-rdf-syntax-ns#type"],
      },
    },
  ],
};
