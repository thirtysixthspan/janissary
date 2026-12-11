import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { messageBus } from '../bus.js';
import type { ModelCatalog } from '../models/catalog-file.js';
import { createCatalogSink, type CatalogSink } from './catalog-push.js';
import type { ClientFrame } from './protocol-frames.js';

const firstCatalog: ModelCatalog = { claude: [{ id: 'one' }] };
const secondCatalog: ModelCatalog = { claude: [{ id: 'two' }] };
const thirdCatalog: ModelCatalog = { claude: [{ id: 'three' }] };

describe('catalog push', () => {
  let current: ModelCatalog;
  let reports: string[];
  let sinks: CatalogSink[];

  const managers = {
    models: {
      snapshot: () => current,
      report: (message: string) => { reports.push(message); },
    },
  };

  function makeSink(host: string, attached = true) {
    const sent: ClientFrame[] = [];
    const channel = {
      attached,
      sent,
      send: (frame: ClientFrame) => { sent.push(frame); },
    };
    const sink = createCatalogSink(managers, host, channel);
    sinks.push(sink);
    return { sink, channel };
  }

  function acceptedSink(host: string, attached = true) {
    const made = makeSink(host, attached);
    made.sink.opened();
    made.sink.accepted();
    made.channel.sent.length = 0;
    return made;
  }

  beforeEach(() => {
    current = firstCatalog;
    reports = [];
    sinks = [];
  });

  afterEach(() => {
    for (const sink of sinks) sink.close();
  });

  it('sends a changed catalog to every live attached sink and records one notice per host', () => {
    const devboxOne = acceptedSink('devbox');
    const devboxTwo = acceptedSink('devbox');
    const laptop = acceptedSink('laptop');

    current = secondCatalog;
    messageBus.emit('models', { type: 'changed' });

    const expected = [{ type: 'models-catalog', catalog: secondCatalog }];
    expect(devboxOne.channel.sent).toEqual(expected);
    expect(devboxTwo.channel.sent).toEqual(expected);
    expect(laptop.channel.sent).toEqual(expected);
    expect(reports).toEqual(['Model catalog sent to devbox.', 'Model catalog sent to laptop.']);
  });

  it('sends nothing for a models event with an unchanged catalog', () => {
    const made = acceptedSink('devbox');

    messageBus.emit('models', { type: 'changed' });

    expect(made.channel.sent).toEqual([]);
    expect(reports).toEqual([]);
  });

  it('holds sends until accepted and then always sends the current catalog without a notice', () => {
    const made = makeSink('devbox');
    const atOpen = made.sink.opened();

    expect(atOpen).toEqual(firstCatalog);
    current = secondCatalog;
    messageBus.emit('models', { type: 'changed' });
    expect(made.channel.sent).toEqual([]);

    made.sink.accepted();

    expect(made.channel.sent).toEqual([{ type: 'models-catalog', catalog: secondCatalog }]);
    expect(reports).toEqual([]);
  });

  it('skips a sink whose channel is not attached', () => {
    const made = acceptedSink('devbox', false);

    current = secondCatalog;
    messageBus.emit('models', { type: 'changed' });

    expect(made.channel.sent).toEqual([]);
    expect(reports).toEqual([]);

    made.channel.attached = true;
    current = thirdCatalog;
    messageBus.emit('models', { type: 'changed' });

    expect(made.channel.sent).toEqual([{ type: 'models-catalog', catalog: thirdCatalog }]);
    expect(reports).toEqual(['Model catalog sent to devbox.']);
  });

  it('stops listening when the last sink closes', () => {
    const made = acceptedSink('devbox');
    made.sink.close();

    current = secondCatalog;
    messageBus.emit('models', { type: 'changed' });

    expect(made.channel.sent).toEqual([]);
    expect(reports).toEqual([]);
    expect(() => made.sink.close()).not.toThrow();
  });
});
