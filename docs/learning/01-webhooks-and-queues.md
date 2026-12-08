# Client and server, webhooks, and why we use a queue

## Overview
- **Client** asks, **server** answers. The client waits for the response.
- **Webhook:** a server calls *your* URL when something happens.
- **Queue:** a list of work to be done later, by someone other than the request handler.

## Why it is needed
Without webhooks you must keep asking "anything new?" (polling).
Without a queue, our API would wait on the customer's server before it could reply.

## How it works
Restaurant picture: the API is the waiter, the queue is the ticket rail, the worker is the cook,
the database is the permanent order book.

## Flow in HookLens (planned, not built yet)
App sends event -> API saves it -> work is queued -> API replies `202 Accepted`
-> worker calls the customer's URL -> result is recorded -> retry later if it failed.

## Code references
None yet. Delivery is not implemented.

## Alternatives and trade-offs
| Approach | Good | Bad |
|---|---|---|
| Call the URL inside the request | Simple | Slow, nowhere to hold failed work |
| Cron job scanning a table | No extra service | Delay between runs, you build retries yourself |
| Queue | Fast replies, delayed retries | Another system that can fail |

## Scenarios and edge cases
- Customer server is slow: the worker waits, our API does not.
- Customer server is down: retry later.
- We save to the database but fail to queue: the two are separate systems, so we need a way to find
  unfinished work and queue it again.
- The same job arrives twice: the worker must check the delivery's state before sending.

## Interview questions
- **Beginner:** What is a webhook? *A request a server sends to your URL when something happens.*
- **Intermediate:** Why reply 202 and not 200? *202 means accepted, with processing still to come.*
- **Advanced:** Can a database write and a queue publish be atomic? *Not across two separate systems
  without extra coordination. Record the intent in the database and recover unpublished work.*
- **Scenario:** A destination hangs for 30 seconds. What protects the rest of the system?
  *Async delivery, a request timeout and a limit on concurrent deliveries.*
- **Coding:** Write a function that says whether an HTTP status should be retried.
- **Follow-up:** Can you guarantee a webhook is delivered exactly once?

## My understanding and gaps
_(for you to fill in)_
