import React from 'react';
import conversation from './art/conversation.svg';
import thread from './art/thread.svg';
import mirror from './art/mirror.svg';
import lens from './art/lens.svg';
import pages from './art/pages.svg';
import book from './art/book.svg';
import pause from './art/pause.svg';

const drawings = {conversation, thread, mirror, lens, pages, book, pause};
type Drawing = keyof typeof drawings;

export function Artwork({name}: {name: Drawing}) {
  return <img className={'drawing ' + name} src={drawings[name]} alt="" aria-hidden="true" />;
}

export function Heading({art, children}: {art: Drawing; children: React.ReactNode}) {
  return <div className="illustrated"><h1>{children}</h1><Artwork name={art}/></div>;
}
