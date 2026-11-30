package com.hisaab.transactions.model;

/**
 * Where a transaction came from. PERSON: a friend paid, and this is my share of it (no account of mine; see
 * Transaction#paidBy). TRANSFER: the other side of a move between my accounts, made by the app when only one side
 * was reported (a card bill paid from a bank whose card never sent an alert); it goes when that move is undone, and
 * becomes the card's own alert if one arrives after all.
 */
public enum TransactionSource { EMAIL, SMS, STATEMENT, MANUAL, ADJUSTMENT, PERSON, TRANSFER }
