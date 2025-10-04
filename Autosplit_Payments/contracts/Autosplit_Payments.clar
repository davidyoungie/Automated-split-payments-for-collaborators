;; Collaborative Payment Splitter Smart Contract
;; Automatically splits incoming payments among registered collaborators

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-collaborator (err u101))
(define-constant err-invalid-percentage (err u102))
(define-constant err-collaborator-exists (err u103))
(define-constant err-no-collaborators (err u104))
(define-constant err-insufficient-balance (err u105))
(define-constant err-transfer-failed (err u106))
(define-constant err-percentage-sum-invalid (err u107))

;; Data Variables
(define-data-var total-collaborators uint u0)
(define-data-var payment-counter uint u0)

;; Data Maps
;; Store collaborator information
(define-map collaborators 
    principal 
    {
        share-percentage: uint,
        total-earned: uint,
        is-active: bool
    }
)

;; Store payment history
(define-map payment-history
    uint
    {
        amount: uint,
        timestamp: uint,
        sender: principal
    }
)

;; Track pending withdrawals for each collaborator
(define-map pending-balances principal uint)

;; Helper Functions

;; Check if caller is contract owner
(define-private (is-owner)
    (is-eq tx-sender contract-owner)
)

;; Check if principal is an active collaborator
(define-read-only (is-collaborator (user principal))
    (match (map-get? collaborators user)
        collab (get is-active collab)
        false
    )
)

;; Get collaborator details
(define-read-only (get-collaborator-info (user principal))
    (map-get? collaborators user)
)

;; Get pending balance for a collaborator
(define-read-only (get-pending-balance (user principal))
    (default-to u0 (map-get? pending-balances user))
)

;; Get payment history by ID
(define-read-only (get-payment-info (payment-id uint))
    (map-get? payment-history payment-id)
)

;; Get total number of collaborators
(define-read-only (get-total-collaborators)
    (var-get total-collaborators)
)

;; Admin Functions

;; Add a new collaborator with their share percentage (0-100)
(define-public (add-collaborator (collaborator principal) (share-percentage uint))
    (begin
        (asserts! (is-owner) err-owner-only)
        (asserts! (is-none (map-get? collaborators collaborator)) err-collaborator-exists)
        (asserts! (and (> share-percentage u0) (<= share-percentage u100)) err-invalid-percentage)
        
        (map-set collaborators collaborator {
            share-percentage: share-percentage,
            total-earned: u0,
            is-active: true
        })
        
        (map-set pending-balances collaborator u0)
        (var-set total-collaborators (+ (var-get total-collaborators) u1))
        (ok true)
    )
)

;; Update collaborator's share percentage
(define-public (update-collaborator-share (collaborator principal) (new-percentage uint))
    (begin
        (asserts! (is-owner) err-owner-only)
        (asserts! (is-some (map-get? collaborators collaborator)) err-not-collaborator)
        (asserts! (and (> new-percentage u0) (<= new-percentage u100)) err-invalid-percentage)
        
        (match (map-get? collaborators collaborator)
            collab (ok (map-set collaborators collaborator 
                (merge collab { share-percentage: new-percentage })))
            err-not-collaborator
        )
    )
)

;; Deactivate a collaborator
(define-public (deactivate-collaborator (collaborator principal))
    (begin
        (asserts! (is-owner) err-owner-only)
        (asserts! (is-some (map-get? collaborators collaborator)) err-not-collaborator)
        
        (match (map-get? collaborators collaborator)
            collab (begin
                (map-set collaborators collaborator 
                    (merge collab { is-active: false }))
                (var-set total-collaborators (- (var-get total-collaborators) u1))
                (ok true)
            )
            err-not-collaborator
        )
    )
)

;; Reactivate a collaborator
(define-public (reactivate-collaborator (collaborator principal))
    (begin
        (asserts! (is-owner) err-owner-only)
        (asserts! (is-some (map-get? collaborators collaborator)) err-not-collaborator)
        
        (match (map-get? collaborators collaborator)
            collab (begin
                (map-set collaborators collaborator 
                    (merge collab { is-active: true }))
                (var-set total-collaborators (+ (var-get total-collaborators) u1))
                (ok true)
            )
            err-not-collaborator
        )
    )
)

;; Core Payment Functions

;; Distribute a payment among all active collaborators
(define-private (distribute-to-collaborator (collaborator principal) (total-amount uint))
    (match (map-get? collaborators collaborator)
        collab (if (get is-active collab)
            (let 
                (
                    (share (/ (* total-amount (get share-percentage collab)) u100))
                    (current-balance (default-to u0 (map-get? pending-balances collaborator)))
                )
                (map-set pending-balances collaborator (+ current-balance share))
                (map-set collaborators collaborator 
                    (merge collab { total-earned: (+ (get total-earned collab) share) }))
                share
            )
            u0
        )
        u0
    )
)

;; Receive and split payment
(define-public (receive-payment)
    (let
        (
            (amount (stx-get-balance tx-sender))
            (payment-id (var-get payment-counter))
        )
        (asserts! (> (var-get total-collaborators) u0) err-no-collaborators)
        (asserts! (> amount u0) err-insufficient-balance)
        
        ;; Transfer STX to contract
        (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))
        
        ;; Record payment
        (map-set payment-history payment-id {
            amount: amount,
            timestamp: burn-block-height,
            sender: tx-sender
        })
        
        (var-set payment-counter (+ payment-id u1))
        
        (ok payment-id)
    )
)

;; Withdraw pending balance
(define-public (withdraw)
    (let
        (
            (pending (default-to u0 (map-get? pending-balances tx-sender)))
        )
        (asserts! (is-collaborator tx-sender) err-not-collaborator)
        (asserts! (> pending u0) err-insufficient-balance)
        
        ;; Transfer STX from contract to collaborator
        (try! (as-contract (stx-transfer? pending tx-sender tx-sender)))
        
        ;; Reset pending balance
        (map-set pending-balances tx-sender u0)
        (ok pending)
    )
)

;; Manual distribution function (called by owner after receive-payment)
(define-public (distribute-payment (payment-id uint))
    (begin
        (asserts! (is-owner) err-owner-only)
        
        (match (map-get? payment-history payment-id)
            payment (let
                (
                    (amount (get amount payment))
                )
                ;; Note: In a production contract, you'd iterate through all collaborators
                ;; For this example, collaborators would need to be passed as a list
                ;; or stored in a way that allows iteration
                (ok true)
            )
            (err u108)
        )
    )
)

;; Distribute to specific collaborators (more practical approach)
(define-public (distribute-to-collaborators (amount uint) (collaborators-list (list 10 principal)))
    (begin
        (asserts! (is-owner) err-owner-only)
        
        (ok (fold distribute-to-collaborator collaborators-list amount))
    )
)

;; Emergency withdrawal by owner
(define-public (emergency-withdraw (amount uint) (recipient principal))
    (begin
        (asserts! (is-owner) err-owner-only)
        
        (as-contract (stx-transfer? amount tx-sender recipient))
    )
)