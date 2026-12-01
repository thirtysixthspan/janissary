import { describe, expect, it } from 'vitest';
import { ReplyPlacement } from './reply-placement';

describe('ReplyPlacement', () => {
  it('writes an echo and lets its reply continue beneath it when nothing came between', () => {
    const placement = new ReplyPlacement();

    expect(placement.echo('acp hello')).toBe(true);
    expect(placement.reply('acp hello')).toBe(false);
  });

  it('repeats the line when anything reached the terminal after the echo', () => {
    const placement = new ReplyPlacement();
    placement.echo('acp hello');
    placement.wrote();

    expect(placement.reply('acp hello')).toBe(true);
  });

  it('repeats the line for a reply to a different command than the last echo', () => {
    const placement = new ReplyPlacement();
    placement.echo('acp first');
    placement.echo('acp second');

    expect(placement.reply('acp first')).toBe(true);
  });

  it('repeats the line for a reply with no echo before it', () => {
    expect(new ReplyPlacement().reply('help')).toBe(true);
  });

  it('consumes the echo, so a second reply to the same line repeats it', () => {
    const placement = new ReplyPlacement();
    placement.echo('acp hello');
    placement.reply('acp hello');

    expect(placement.reply('acp hello')).toBe(true);
  });

  it('skips the echo of a line whose reply was the last write, once', () => {
    const placement = new ReplyPlacement();
    placement.reply('acp reset');

    expect(placement.echo('acp reset')).toBe(false);
    expect(placement.echo('acp reset')).toBe(true);
  });

  it('writes the echo when output came between the reply and the dispatch answer', () => {
    const placement = new ReplyPlacement();
    placement.reply('acp reset');
    placement.wrote();

    expect(placement.echo('acp reset')).toBe(true);
  });

  it('counts a reply written beneath its echo as a write', () => {
    const placement = new ReplyPlacement();
    placement.echo('acp first');
    placement.reply('acp first');

    expect(placement.echo('acp second')).toBe(true);
    expect(placement.reply('acp second')).toBe(false);
  });

  it('lets a typed question answer continue beneath its echo after output came between', () => {
    const placement = new ReplyPlacement();
    placement.echo('question batch', 'q1');
    placement.wrote();

    expect(placement.reply('question batch', 'q1')).toBe(false);
  });

  it('repeats the line of a question answer whose echo was never written', () => {
    expect(new ReplyPlacement().reply('question batch', 'q1')).toBe(true);
  });

  it('releases a question echo when its answer is written, so a second delivery repeats the line', () => {
    const placement = new ReplyPlacement();
    placement.echo('question batch', 'q1');
    placement.reply('question batch', 'q1');

    expect(placement.reply('question batch', 'q1')).toBe(true);
  });

  it('keeps two question echoes of the same line apart by their ids', () => {
    const placement = new ReplyPlacement();
    placement.echo('question batch', 'q1');
    placement.echo('question batch', 'q2');
    placement.wrote();

    expect(placement.reply('question batch', 'q2')).toBe(false);
    expect(placement.reply('question batch', 'q1')).toBe(false);
  });

  it('writes a question echo even when a reply to the same line was the last write', () => {
    const placement = new ReplyPlacement();
    placement.reply('question batch');

    expect(placement.echo('question batch', 'q1')).toBe(true);
  });
});
