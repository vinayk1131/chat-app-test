import {
  FieldPath,
  FieldValue,
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { Inject, Injectable } from '@nestjs/common';
import { conflict, ContentionException, forbidden, notFound } from '../common/exceptions.js';
import { FIRESTORE } from '../firebase/firebase.module.js';

/** gRPC status ABORTED: the transaction lost a lock race on every attempt. */
const GRPC_ABORTED = 10;

/*
 * Firestore layout
 *
 *   chats/{chatId}                          { lastSeq, lastMessageId, updatedAt }
 *   chats/{chatId}/messages/{messageId}     MessageDoc
 *   chats/{chatId}/memberStates/{userId}    MemberStateDoc   (last seen message)
 *
 * Ordering: every message gets a per-chat, gap-free `seq` allocated inside a
 * transaction on the chat counter doc. Server timestamps alone are not a total
 * order (ties, clock skew across writers), and `seq` also gives us a stable
 * pagination cursor and a cheap "is this newer?" comparison for last-seen.
 * Trade-off: one counter doc per chat caps sustained writes at roughly
 * 1 msg/sec/chat before contention retries kick in; very high-throughput
 * chats would need a sharded scheme.
 */

interface ChatCounterDoc {
  lastSeq: number;
}

interface MessageDoc {
  senderId: string;
  text: string | null;
  seq: number;
  createdAt: Timestamp;
  editedAt: Timestamp | null;
  deletedAt: Timestamp | null;
  /** userId -> time the user read this message. Bounded by chat size. */
  readBy: Record<string, Timestamp>;
}

interface MemberStateDoc {
  lastSeenMessageId: string;
  lastSeenSeq: number;
  updatedAt: Timestamp;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  text: string | null;
  seq: number;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  deletedAt: string | null;
  readBy: Record<string, string>;
}

export interface LastSeen {
  userId: string;
  lastSeenMessageId: string;
  lastSeenSeq: number;
  updatedAt: string;
}

const iso = (t: Timestamp): string => t.toDate().toISOString();
const isoOrNull = (t: Timestamp | null | undefined): string | null => (t ? iso(t) : null);

function toMessage(chatId: string, snap: DocumentSnapshot): Message {
  const d = snap.data() as MessageDoc;
  return {
    id: snap.id,
    chatId,
    senderId: d.senderId,
    text: d.deletedAt ? null : d.text,
    seq: d.seq,
    createdAt: iso(d.createdAt),
    editedAt: isoOrNull(d.editedAt),
    deleted: d.deletedAt != null,
    deletedAt: isoOrNull(d.deletedAt),
    readBy: Object.fromEntries(Object.entries(d.readBy ?? {}).map(([uid, t]) => [uid, iso(t)])),
  };
}

function toLastSeen(snap: DocumentSnapshot): LastSeen {
  const d = snap.data() as MemberStateDoc;
  return {
    userId: snap.id,
    lastSeenMessageId: d.lastSeenMessageId,
    lastSeenSeq: d.lastSeenSeq,
    updatedAt: iso(d.updatedAt),
  };
}

@Injectable()
export class MessagesRepository {
  constructor(@Inject(FIRESTORE) private readonly db: Firestore) {}

  /**
   * Runs a Firestore transaction (the SDK retries on contention), mapping
   * exhausted retries to a retryable 503 rather than an opaque 500.
   */
  private async runTx<T>(fn: (tx: Transaction) => Promise<T>, maxAttempts = 5): Promise<T> {
    try {
      return await this.db.runTransaction(fn, { maxAttempts });
    } catch (err) {
      if (typeof err === 'object' && err !== null && (err as { code?: unknown }).code === GRPC_ABORTED) {
        throw new ContentionException();
      }
      throw err;
    }
  }

  private chatRef(chatId: string): DocumentReference {
    return this.db.collection('chats').doc(chatId);
  }

  private messageRef(chatId: string, messageId: string): DocumentReference {
    return this.chatRef(chatId).collection('messages').doc(messageId);
  }

  private memberStateRef(chatId: string, userId: string): DocumentReference {
    return this.chatRef(chatId).collection('memberStates').doc(userId);
  }

  /**
   * Appends a message. If `clientMessageId` is given it becomes the document
   * ID, which makes client retries idempotent: a resend returns the original
   * message instead of creating a duplicate.
   */
  async create(input: {
    chatId: string;
    senderId: string;
    text: string;
    clientMessageId?: string | undefined;
  }): Promise<{ message: Message; created: boolean }> {
    const chatRef = this.chatRef(input.chatId);
    const msgRef = input.clientMessageId
      ? this.messageRef(input.chatId, input.clientMessageId)
      : chatRef.collection('messages').doc();

    const created = await this.runTx(async (tx) => {
      // All reads must happen before any writes in a Firestore transaction.
      const [counterSnap, existingSnap] = await Promise.all([tx.get(chatRef), tx.get(msgRef)]);

      if (existingSnap.exists) {
        if ((existingSnap.data() as MessageDoc).senderId !== input.senderId) {
          throw conflict('clientMessageId is already used by another message');
        }
        return false;
      }

      const seq = ((counterSnap.data() as ChatCounterDoc | undefined)?.lastSeq ?? 0) + 1;
      tx.set(
        chatRef,
        { lastSeq: seq, lastMessageId: msgRef.id, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      tx.create(msgRef, {
        senderId: input.senderId,
        text: input.text,
        seq,
        createdAt: FieldValue.serverTimestamp(),
        editedAt: null,
        deletedAt: null,
        readBy: {},
      });
      return true;
    }, 10);

    // Re-read so the response carries the resolved server timestamp.
    return { message: toMessage(input.chatId, await msgRef.get()), created };
  }

  async findById(chatId: string, messageId: string): Promise<Message | null> {
    const snap = await this.messageRef(chatId, messageId).get();
    return snap.exists ? toMessage(chatId, snap) : null;
  }

  /**
   * Returns up to `limit` messages in ascending `seq` order: the most recent
   * page, or the page immediately before `beforeSeq` when paginating back.
   */
  async list(
    chatId: string,
    opts: { limit: number; beforeSeq?: number | undefined },
  ): Promise<{ messages: Message[]; nextBeforeSeq: number | null }> {
    let query = this.chatRef(chatId).collection('messages').orderBy('seq', 'desc');
    if (opts.beforeSeq !== undefined) query = query.where('seq', '<', opts.beforeSeq);

    // Fetch one extra to know whether an older page exists without a count query.
    const snap = await query.limit(opts.limit + 1).get();
    const docs = snap.docs.slice(0, opts.limit);
    const messages = docs.map((d) => toMessage(chatId, d)).reverse();
    const oldest = messages[0];

    return {
      messages,
      nextBeforeSeq: snap.docs.length > opts.limit && oldest ? oldest.seq : null,
    };
  }

  /**
   * Idempotently records that `userId` read the message. The first read time
   * is preserved; re-marking is a no-op.
   */
  async markRead(chatId: string, messageId: string, userId: string): Promise<{ readAt: string; updated: boolean }> {
    const ref = this.messageRef(chatId, messageId);
    const existing = await this.runTx(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw notFound('Message', messageId);
      const d = snap.data() as MessageDoc;
      // A sender has implicitly read their own message; don't record it, so
      // readBy keeps meaning "read by recipients".
      if (d.senderId === userId) return d.createdAt;
      const already = d.readBy?.[userId];
      if (already) return already;
      // FieldPath avoids any ambiguity from characters in the user ID.
      tx.update(ref, new FieldPath('readBy', userId), FieldValue.serverTimestamp());
      return null;
    });

    if (existing) return { readAt: iso(existing), updated: false };
    const after = (await ref.get()).data() as MessageDoc;
    return { readAt: iso(after.readBy[userId]!), updated: true };
  }

  /**
   * Moves the user's last-seen pointer forward. Pointers only advance: a
   * delayed request for an older message cannot move it backwards.
   */
  async updateLastSeen(chatId: string, userId: string, messageId: string): Promise<{ lastSeen: LastSeen; updated: boolean }> {
    const msgRef = this.messageRef(chatId, messageId);
    const stateRef = this.memberStateRef(chatId, userId);

    const updated = await this.runTx(async (tx) => {
      const [msgSnap, stateSnap] = await Promise.all([tx.get(msgRef), tx.get(stateRef)]);
      if (!msgSnap.exists) throw notFound('Message', messageId);

      const seq = (msgSnap.data() as MessageDoc).seq;
      const current = stateSnap.data() as MemberStateDoc | undefined;
      if (current && current.lastSeenSeq >= seq) return false;

      tx.set(stateRef, {
        lastSeenMessageId: messageId,
        lastSeenSeq: seq,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });

    return { lastSeen: toLastSeen(await stateRef.get()), updated };
  }

  async listLastSeen(chatId: string): Promise<LastSeen[]> {
    const snap = await this.chatRef(chatId).collection('memberStates').get();
    return snap.docs.map(toLastSeen);
  }

  async edit(chatId: string, messageId: string, editorId: string, text: string): Promise<Message> {
    const ref = this.messageRef(chatId, messageId);
    await this.runTx(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw notFound('Message', messageId);
      const d = snap.data() as MessageDoc;
      if (d.senderId !== editorId) throw forbidden('Only the sender can edit a message');
      if (d.deletedAt) throw conflict('Cannot edit a deleted message');
      tx.update(ref, { text, editedAt: FieldValue.serverTimestamp() });
    });
    return toMessage(chatId, await ref.get());
  }

  /**
   * Soft delete: the document stays as a tombstone so `seq` ordering, cursors
   * and last-seen pointers remain valid; the text is wiped.
   * Authorisation is decided by the caller.
   */
  async softDelete(
    chatId: string,
    messageId: string,
    canDelete: (senderId: string) => boolean,
  ): Promise<Message> {
    const ref = this.messageRef(chatId, messageId);
    await this.runTx(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw notFound('Message', messageId);
      const d = snap.data() as MessageDoc;
      if (!canDelete(d.senderId)) throw forbidden('You cannot delete this message');
      if (d.deletedAt) return; // idempotent
      tx.update(ref, { text: null, deletedAt: FieldValue.serverTimestamp() });
    });
    return toMessage(chatId, await ref.get());
  }
}
