
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "addresses": {
                  Row: {
                    "city": string,"created_at": string,"customer_id": string,"first_name": string,"id": string,"is_default": boolean,"last_name": string,"line1": string,"line2": string,"phone": string,"postal_code": string,"province": string,"suburb": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"customer_id": string,"first_name"?: string,"id"?: string,"is_default"?: boolean,"last_name"?: string,"line1": string,"line2"?: string,"phone"?: string,"postal_code": string,"province": string,"suburb"?: string
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"customer_id"?: string,"first_name"?: string,"id"?: string,"is_default"?: boolean,"last_name"?: string,"line1"?: string,"line2"?: string,"phone"?: string,"postal_code"?: string,"province"?: string,"suburb"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "addresses_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_recipients": {
                  Row: {
                    "attempts": number,"bounced_at": string | null,"campaign_id": string,"clicked_at": string | null,"complained_at": string | null,"delivered_at": string | null,"email": string,"id": string,"last_error": string | null,"locked_at": string | null,"opened_at": string | null,"provider_id": string | null,"sent_at": string | null,"status": string,"subscriber_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"bounced_at"?: string | null,"campaign_id": string,"clicked_at"?: string | null,"complained_at"?: string | null,"delivered_at"?: string | null,"email": string,"id"?: string,"last_error"?: string | null,"locked_at"?: string | null,"opened_at"?: string | null,"provider_id"?: string | null,"sent_at"?: string | null,"status"?: string,"subscriber_id"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"bounced_at"?: string | null,"campaign_id"?: string,"clicked_at"?: string | null,"complained_at"?: string | null,"delivered_at"?: string | null,"email"?: string,"id"?: string,"last_error"?: string | null,"locked_at"?: string | null,"opened_at"?: string | null,"provider_id"?: string | null,"sent_at"?: string | null,"status"?: string,"subscriber_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_recipients_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_recipients_subscriber_id_fkey"
      columns: ["subscriber_id"]
isOneToOne: false
      referencedRelation: "subscribers"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "audience": NonNullable<Json>,"blocks": NonNullable<Json>,"created_at": string,"created_by": string | null,"finished_at": string | null,"id": string,"name": string,"preheader": string,"scheduled_at": string | null,"started_at": string | null,"status": string,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: NonNullable<Json>,"blocks"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"finished_at"?: string | null,"id"?: string,"name": string,"preheader"?: string,"scheduled_at"?: string | null,"started_at"?: string | null,"status"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Update: {
                    "audience"?: NonNullable<Json>,"blocks"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"finished_at"?: string | null,"id"?: string,"name"?: string,"preheader"?: string,"scheduled_at"?: string | null,"started_at"?: string | null,"status"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cart_items": {
                  Row: {
                    "cart_id": string,"created_at": string,"quantity": number,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cart_id": string,"created_at"?: string,"quantity": number,"variant_id": string
                  }
                  Update: {
                    "cart_id"?: string,"created_at"?: string,"quantity"?: number,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_cart_id_fkey"
      columns: ["cart_id"]
isOneToOne: false
      referencedRelation: "carts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cart_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"carts": {
                  Row: {
                    "accepts_marketing": boolean,"created_at": string,"customer_id": string | null,"discount_code": string | null,"email": string | null,"first_name": string,"id": string,"pending_order_id": string | null,"recovery_queued_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_marketing"?: boolean,"created_at"?: string,"customer_id"?: string | null,"discount_code"?: string | null,"email"?: string | null,"first_name"?: string,"id"?: string,"pending_order_id"?: string | null,"recovery_queued_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "accepts_marketing"?: boolean,"created_at"?: string,"customer_id"?: string | null,"discount_code"?: string | null,"email"?: string | null,"first_name"?: string,"id"?: string,"pending_order_id"?: string | null,"recovery_queued_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carts_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carts_pending_order_id_fkey"
      columns: ["pending_order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_products": {
                  Row: {
                    "collection_id": string,"position": number,"product_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"position"?: number,"product_id": string
                  }
                  Update: {
                    "collection_id"?: string,"position"?: number,"product_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_products_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_products_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_products_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "storefront_products"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "created_at": string,"description_html": string,"handle": string,"id": string,"image_path": string | null,"is_published": boolean,"position": number,"seo_description": string | null,"seo_title": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description_html"?: string,"handle": string,"id"?: string,"image_path"?: string | null,"is_published"?: boolean,"position"?: number,"seo_description"?: string | null,"seo_title"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description_html"?: string,"handle"?: string,"id"?: string,"image_path"?: string | null,"is_published"?: boolean,"position"?: number,"seo_description"?: string | null,"seo_title"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"contact_messages": {
                  Row: {
                    "created_at": string,"email": string,"handled_at": string | null,"id": string,"message": string,"name": string,"phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"handled_at"?: string | null,"id"?: string,"message": string,"name"?: string,"phone"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"handled_at"?: string | null,"id"?: string,"message"?: string,"name"?: string,"phone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"customers": {
                  Row: {
                    "created_at": string,"email": string,"first_name": string,"id": string,"last_name": string,"phone": string,"shopify_id": string | null,"tags": (string)[],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"first_name"?: string,"id"?: string,"last_name"?: string,"phone"?: string,"shopify_id"?: string | null,"tags"?: (string)[],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"first_name"?: string,"id"?: string,"last_name"?: string,"phone"?: string,"shopify_id"?: string | null,"tags"?: (string)[],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"discount_redemptions": {
                  Row: {
                    "created_at": string,"discount_id": string,"email": string,"order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"discount_id": string,"email": string,"order_id": string
                  }
                  Update: {
                    "created_at"?: string,"discount_id"?: string,"email"?: string,"order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discount_redemptions_discount_id_fkey"
      columns: ["discount_id"]
isOneToOne: false
      referencedRelation: "discounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"discounts": {
                  Row: {
                    "applies_to": string,"code": string | null,"collection_ids": (string)[],"created_at": string,"ends_at": string | null,"excludes_sale_items": boolean,"first_order_only": boolean,"id": string,"is_active": boolean,"kind": string,"min_quantity": number,"min_subtotal_cents": number,"per_customer_limit": number | null,"product_ids": (string)[],"starts_at": string,"title": string,"updated_at": string,"usage_limit": number | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_to"?: string,"code"?: string | null,"collection_ids"?: (string)[],"created_at"?: string,"ends_at"?: string | null,"excludes_sale_items"?: boolean,"first_order_only"?: boolean,"id"?: string,"is_active"?: boolean,"kind": string,"min_quantity"?: number,"min_subtotal_cents"?: number,"per_customer_limit"?: number | null,"product_ids"?: (string)[],"starts_at"?: string,"title": string,"updated_at"?: string,"usage_limit"?: number | null,"value"?: number
                  }
                  Update: {
                    "applies_to"?: string,"code"?: string | null,"collection_ids"?: (string)[],"created_at"?: string,"ends_at"?: string | null,"excludes_sale_items"?: boolean,"first_order_only"?: boolean,"id"?: string,"is_active"?: boolean,"kind"?: string,"min_quantity"?: number,"min_subtotal_cents"?: number,"per_customer_limit"?: number | null,"product_ids"?: (string)[],"starts_at"?: string,"title"?: string,"updated_at"?: string,"usage_limit"?: number | null,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"email_automations": {
                  Row: {
                    "body": string,"category": string,"delay_minutes": number,"description": string,"discount_code": string | null,"heading": string,"is_enabled": boolean,"key": string,"name": string,"position": number,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"category"?: string,"delay_minutes"?: number,"description"?: string,"discount_code"?: string | null,"heading": string,"is_enabled"?: boolean,"key": string,"name": string,"position"?: number,"subject": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"category"?: string,"delay_minutes"?: number,"description"?: string,"discount_code"?: string | null,"heading"?: string,"is_enabled"?: boolean,"key"?: string,"name"?: string,"position"?: number,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_events": {
                  Row: {
                    "created_at": string,"id": string,"provider_id": string | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"provider_id"?: string | null,"type": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"provider_id"?: string | null,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"automation_key": string,"created_at": string,"id": string,"idempotency_key": string,"last_error": string | null,"locked_at": string | null,"order_id": string | null,"payload": NonNullable<Json>,"provider_id": string | null,"send_after": string,"sent_at": string | null,"status": string,"to_email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"automation_key": string,"created_at"?: string,"id"?: string,"idempotency_key": string,"last_error"?: string | null,"locked_at"?: string | null,"order_id"?: string | null,"payload"?: NonNullable<Json>,"provider_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"to_email": string
                  }
                  Update: {
                    "attempts"?: number,"automation_key"?: string,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"last_error"?: string | null,"locked_at"?: string | null,"order_id"?: string | null,"payload"?: NonNullable<Json>,"provider_id"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"to_email"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_outbox_automation_key_fkey"
      columns: ["automation_key"]
isOneToOne: false
      referencedRelation: "email_automations"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "email_outbox_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"delta": number,"id": number,"note": string | null,"order_id": string | null,"reason": string,"stock_after": number,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"delta": number,"id"?: never,"note"?: string | null,"order_id"?: string | null,"reason": string,"stock_after": number,"variant_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"delta"?: number,"id"?: never,"note"?: string | null,"order_id"?: string | null,"reason"?: string,"stock_after"?: number,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"id": number,"kind": string,"message": string,"order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: never,"kind": string,"message": string,"order_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: never,"kind"?: string,"message"?: string,"order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "discount_cents": number,"id": string,"image_path": string | null,"order_id": string,"product_handle": string,"product_id": string | null,"quantity": number,"sku": string,"title": string,"total_cents": number,"unit_price_cents": number,"variant_id": string | null,"variant_title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "discount_cents"?: number,"id"?: string,"image_path"?: string | null,"order_id": string,"product_handle"?: string,"product_id"?: string | null,"quantity": number,"sku"?: string,"title": string,"total_cents": number,"unit_price_cents": number,"variant_id"?: string | null,"variant_title"?: string
                  }
                  Update: {
                    "discount_cents"?: number,"id"?: string,"image_path"?: string | null,"order_id"?: string,"product_handle"?: string,"product_id"?: string | null,"quantity"?: number,"sku"?: string,"title"?: string,"total_cents"?: number,"unit_price_cents"?: number,"variant_id"?: string | null,"variant_title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "storefront_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "access_token": string,"cancel_reason": string | null,"cancelled_at": string | null,"cart_id": string | null,"courier": string,"created_at": string,"customer_id": string | null,"customer_note": string,"delivered_at": string | null,"discount_cents": number,"discount_id": string | null,"discount_label": string | null,"email": string,"first_name": string,"fulfilment_status": string,"id": string,"last_name": string,"needs_attention": string | null,"number": number,"paid_at": string | null,"payment_status": string,"phone": string,"refunded_cents": number,"reserved_until": string | null,"shipped_at": string | null,"shipping_address": Json | null,"shipping_cents": number,"shipping_kind": string,"shipping_method_id": string | null,"shipping_name": string,"stock_state": string,"subtotal_cents": number,"total_cents": number,"tracking_number": string,"tracking_url": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token"?: string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cart_id"?: string | null,"courier"?: string,"created_at"?: string,"customer_id"?: string | null,"customer_note"?: string,"delivered_at"?: string | null,"discount_cents"?: number,"discount_id"?: string | null,"discount_label"?: string | null,"email": string,"first_name"?: string,"fulfilment_status"?: string,"id"?: string,"last_name"?: string,"needs_attention"?: string | null,"number"?: number,"paid_at"?: string | null,"payment_status"?: string,"phone"?: string,"refunded_cents"?: number,"reserved_until"?: string | null,"shipped_at"?: string | null,"shipping_address"?: Json | null,"shipping_cents"?: number,"shipping_kind"?: string,"shipping_method_id"?: string | null,"shipping_name"?: string,"stock_state"?: string,"subtotal_cents": number,"total_cents": number,"tracking_number"?: string,"tracking_url"?: string,"updated_at"?: string
                  }
                  Update: {
                    "access_token"?: string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cart_id"?: string | null,"courier"?: string,"created_at"?: string,"customer_id"?: string | null,"customer_note"?: string,"delivered_at"?: string | null,"discount_cents"?: number,"discount_id"?: string | null,"discount_label"?: string | null,"email"?: string,"first_name"?: string,"fulfilment_status"?: string,"id"?: string,"last_name"?: string,"needs_attention"?: string | null,"number"?: number,"paid_at"?: string | null,"payment_status"?: string,"phone"?: string,"refunded_cents"?: number,"reserved_until"?: string | null,"shipped_at"?: string | null,"shipping_address"?: Json | null,"shipping_cents"?: number,"shipping_kind"?: string,"shipping_method_id"?: string | null,"shipping_name"?: string,"stock_state"?: string,"subtotal_cents"?: number,"total_cents"?: number,"tracking_number"?: string,"tracking_url"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_cart_id_fkey"
      columns: ["cart_id"]
isOneToOne: false
      referencedRelation: "carts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_discount_id_fkey"
      columns: ["discount_id"]
isOneToOne: false
      referencedRelation: "discounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_shipping_method_id_fkey"
      columns: ["shipping_method_id"]
isOneToOne: false
      referencedRelation: "shipping_methods"
      referencedColumns: ["id"]
    }
                  ]
                },"pages": {
                  Row: {
                    "body_html": string,"created_at": string,"excerpt": string,"handle": string,"id": string,"image_path": string | null,"is_published": boolean,"kind": string,"published_at": string,"seo_description": string | null,"seo_title": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body_html"?: string,"created_at"?: string,"excerpt"?: string,"handle": string,"id"?: string,"image_path"?: string | null,"is_published"?: boolean,"kind"?: string,"published_at"?: string,"seo_description"?: string | null,"seo_title"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body_html"?: string,"created_at"?: string,"excerpt"?: string,"handle"?: string,"id"?: string,"image_path"?: string | null,"is_published"?: boolean,"kind"?: string,"published_at"?: string,"seo_description"?: string | null,"seo_title"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"created_at": string,"fee_cents": number,"id": string,"order_id": string,"provider": string,"provider_payment_id": string,"raw": NonNullable<Json>,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"fee_cents"?: number,"id"?: string,"order_id": string,"provider": string,"provider_payment_id": string,"raw"?: NonNullable<Json>,"status": string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"fee_cents"?: number,"id"?: string,"order_id"?: string,"provider"?: string,"provider_payment_id"?: string,"raw"?: NonNullable<Json>,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "alt": string,"created_at": string,"height": number | null,"id": string,"path": string,"position": number,"product_id": string,"variant_id": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string,"created_at"?: string,"height"?: number | null,"id"?: string,"path": string,"position"?: number,"product_id": string,"variant_id"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "alt"?: string,"created_at"?: string,"height"?: number | null,"id"?: string,"path"?: string,"position"?: number,"product_id"?: string,"variant_id"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "storefront_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "allow_backorder": boolean,"compare_at_price_cents": number | null,"created_at": string,"id": string,"option_values": (string)[],"position": number,"price_cents": number,"product_id": string,"shopify_id": string | null,"sku": string | null,"stock_on_hand": number,"stock_reserved": number,"title": string,"track_inventory": boolean,"updated_at": string,"weight_grams": number,"available_units": number | null
                  }
                  ComputedFields: "available_units"
                  Insert: {
                    "allow_backorder"?: boolean,"compare_at_price_cents"?: number | null,"created_at"?: string,"id"?: string,"option_values"?: (string)[],"position"?: number,"price_cents": number,"product_id": string,"shopify_id"?: string | null,"sku"?: string | null,"stock_on_hand"?: number,"stock_reserved"?: number,"title"?: string,"track_inventory"?: boolean,"updated_at"?: string,"weight_grams"?: number
                  }
                  Update: {
                    "allow_backorder"?: boolean,"compare_at_price_cents"?: number | null,"created_at"?: string,"id"?: string,"option_values"?: (string)[],"position"?: number,"price_cents"?: number,"product_id"?: string,"shopify_id"?: string | null,"sku"?: string | null,"stock_on_hand"?: number,"stock_reserved"?: number,"title"?: string,"track_inventory"?: boolean,"updated_at"?: string,"weight_grams"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "storefront_products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "care_guide_handle": string | null,"created_at": string,"description_html": string,"handle": string,"id": string,"is_featured": boolean,"option_names": (string)[],"product_type": string,"published_at": string | null,"search_text": string,"seo_description": string | null,"seo_title": string | null,"shopify_id": string | null,"status": string,"tags": (string)[],"title": string,"updated_at": string,"vendor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "care_guide_handle"?: string | null,"created_at"?: string,"description_html"?: string,"handle": string,"id"?: string,"is_featured"?: boolean,"option_names"?: (string)[],"product_type"?: string,"published_at"?: string | null,"search_text"?: string,"seo_description"?: string | null,"seo_title"?: string | null,"shopify_id"?: string | null,"status"?: string,"tags"?: (string)[],"title": string,"updated_at"?: string,"vendor"?: string
                  }
                  Update: {
                    "care_guide_handle"?: string | null,"created_at"?: string,"description_html"?: string,"handle"?: string,"id"?: string,"is_featured"?: boolean,"option_names"?: (string)[],"product_type"?: string,"published_at"?: string | null,"search_text"?: string,"seo_description"?: string | null,"seo_title"?: string | null,"shopify_id"?: string | null,"status"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"vendor"?: string
                  }
                  Relationships: [
                    
                  ]
                },"refunds": {
                  Row: {
                    "actor_id": string | null,"amount_cents": number,"created_at": string,"id": string,"order_id": string,"reason": string,"restocked": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"amount_cents": number,"created_at"?: string,"id"?: string,"order_id": string,"reason"?: string,"restocked"?: boolean
                  }
                  Update: {
                    "actor_id"?: string | null,"amount_cents"?: number,"created_at"?: string,"id"?: string,"order_id"?: string,"reason"?: string,"restocked"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"shipping_methods": {
                  Row: {
                    "created_at": string,"description": string,"free_over_cents": number | null,"id": string,"is_active": boolean,"kind": string,"name": string,"position": number,"price_cents": number,"provinces": (string)[],"tracking_url_template": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"free_over_cents"?: number | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"name": string,"position"?: number,"price_cents"?: number,"provinces"?: (string)[],"tracking_url_template"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"free_over_cents"?: number | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"name"?: string,"position"?: number,"price_cents"?: number,"provinces"?: (string)[],"tracking_url_template"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff_invites": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stock_alerts": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"notified_at": string | null,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: string,"notified_at"?: string | null,"variant_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"notified_at"?: string | null,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_alerts_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"store_settings": {
                  Row: {
                    "announcement": string,"dispatch_note": string,"hero_heading": string,"hero_image_path": string | null,"hero_text": string,"id": boolean,"low_stock_threshold": number,"notification_email": string,"order_prefix": string,"phone": string,"pickup_address": string,"pickup_hours": string,"pickup_name": string,"reservation_minutes": number,"social_links": NonNullable<Json>,"store_name": string,"support_email": string,"tagline": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement"?: string,"dispatch_note"?: string,"hero_heading"?: string,"hero_image_path"?: string | null,"hero_text"?: string,"id"?: boolean,"low_stock_threshold"?: number,"notification_email"?: string,"order_prefix"?: string,"phone"?: string,"pickup_address"?: string,"pickup_hours"?: string,"pickup_name"?: string,"reservation_minutes"?: number,"social_links"?: NonNullable<Json>,"store_name"?: string,"support_email"?: string,"tagline"?: string,"updated_at"?: string
                  }
                  Update: {
                    "announcement"?: string,"dispatch_note"?: string,"hero_heading"?: string,"hero_image_path"?: string | null,"hero_text"?: string,"id"?: boolean,"low_stock_threshold"?: number,"notification_email"?: string,"order_prefix"?: string,"phone"?: string,"pickup_address"?: string,"pickup_hours"?: string,"pickup_name"?: string,"reservation_minutes"?: number,"social_links"?: NonNullable<Json>,"store_name"?: string,"support_email"?: string,"tagline"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subscribers": {
                  Row: {
                    "consent_at": string | null,"created_at": string,"email": string,"first_name": string,"id": string,"source": string,"status": string,"tags": (string)[],"token": string,"unsubscribed_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_at"?: string | null,"created_at"?: string,"email": string,"first_name"?: string,"id"?: string,"source"?: string,"status"?: string,"tags"?: (string)[],"token"?: string,"unsubscribed_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "consent_at"?: string | null,"created_at"?: string,"email"?: string,"first_name"?: string,"id"?: string,"source"?: string,"status"?: string,"tags"?: (string)[],"token"?: string,"unsubscribed_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "campaign_stats": {
                  Row: {
                    "bounced": number,"campaign_id": string,"clicked": number,"complained": number,"delivered": number,"failed": number,"opened": number,"recipients": number,"sent": number,"waiting": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "campaign_recipients_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"storefront_products": {
                  Row: {
                    "collection_handles": (string)[],"compare_at_price_cents": number | null,"default_variant_id": string | null,"handle": string,"hover_image_path": string | null,"id": string,"image_alt": string | null,"image_path": string | null,"in_stock": boolean | null,"is_featured": boolean,"on_sale": boolean | null,"price_max_cents": number | null,"price_min_cents": number | null,"product_type": string,"published_at": string | null,"search_text": string,"tags": (string)[],"title": string,"units_available": number | null,"variant_count": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "adjust_stock":
{ Args: { "p_mode": string,"p_note"?: string,"p_quantity": number,"p_reason"?: string,"p_variant_id": string }; Returns: number
                           },
"allocate_discount":
{ Args: { "d": Omit<Database["public"]['Tables']["discounts"]['Row'], Database["public"]['Tables']["discounts"]['ComputedFields']>,"p_lines": Json }; Returns: Json
                           },
"assert_staff":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"audience_count":
{ Args: { "p_audience": Json }; Returns: number
                           },
"audience_members":
{ Args: { "p_audience": Json }; Returns: {
              "consent_at": string | null,
"created_at": string,
"email": string,
"first_name": string,
"id": string,
"source": string,
"status": string,
"tags": (string)[],
"token": string,
"unsubscribed_at": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "subscribers"
        isOneToOne: false
        isSetofReturn: true
      } },
"available_units":
{ Args: { "v": Omit<Database["public"]['Tables']["product_variants"]['Row'], Database["public"]['Tables']["product_variants"]['ComputedFields']> }; Returns: number
                           },
"cancel_order":
{ Args: { "p_notify"?: boolean,"p_order_id": string,"p_reason": string,"p_restock"?: boolean }; Returns: undefined
                           },
"claim_campaign_batch":
{ Args: { "p_limit"?: number }; Returns: {
              "campaign_id": string,"email": string,"first_name": string,"recipient_id": string,"token": string
            }[]
                           },
"claim_outbox":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,
"automation_key": string,
"created_at": string,
"id": string,
"idempotency_key": string,
"last_error": string | null,
"locked_at": string | null,
"order_id": string | null,
"payload": NonNullable<Json>,
"provider_id": string | null,
"send_after": string,
"sent_at": string | null,
"status": string,
"to_email": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "email_outbox"
        isOneToOne: false
        isSetofReturn: true
      } },
"closest_products":
{ Args: { "p_query": string }; Returns: {
              "collection_handles": (string)[],
"compare_at_price_cents": number | null,
"default_variant_id": string | null,
"handle": string,
"hover_image_path": string | null,
"id": string,
"image_alt": string | null,
"image_path": string | null,
"in_stock": boolean | null,
"is_featured": boolean,
"on_sale": boolean | null,
"price_max_cents": number | null,
"price_min_cents": number | null,
"product_type": string,
"published_at": string | null,
"search_text": string,
"tags": (string)[],
"title": string,
"units_available": number | null,
"variant_count": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "storefront_products"
        isOneToOne: false
        isSetofReturn: true
      } },
"confirm_payment":
{ Args: { "p_amount_cents": number,"p_fee_cents"?: number,"p_order_id": string,"p_provider": string,"p_provider_payment_id": string,"p_raw"?: Json }; Returns: string
                           },
"confirm_subscription":
{ Args: { "p_token": string }; Returns: boolean
                           },
"dashboard_stats":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"discount_problem":
{ Args: { "d": Omit<Database["public"]['Tables']["discounts"]['Row'], Database["public"]['Tables']["discounts"]['ComputedFields']>,"p_email": string,"p_quantity": number,"p_subtotal": number }; Returns: string
                           },
"expire_order":
{ Args: { "p_message": string,"p_order_id": string }; Returns: undefined
                           },
"expire_unpaid_orders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_order_paid":
{ Args: { "p_order_id": string,"p_reference": string }; Returns: string
                           },
"order_email_payload":
{ Args: { "p_order_id": string }; Returns: Json
                           },
"place_order":
{ Args: { "p_cart_id": string,"p_details": Json }; Returns: Json
                           },
"queue_abandoned_carts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"queue_email":
{ Args: { "p_idempotency_key": string,"p_key": string,"p_order_id"?: string,"p_payload": Json,"p_to": string }; Returns: undefined
                           },
"quote_cart":
{ Args: { "p_cart_id": string,"p_province"?: string,"p_shipping_method_id"?: string }; Returns: Json
                           },
"quote_items":
{ Args: { "p_discount_code"?: string,"p_email"?: string,"p_held_order_id"?: string,"p_items": Json,"p_province"?: string,"p_shipping_method_id"?: string }; Returns: Json
                           },
"record_refund":
{ Args: { "p_amount_cents": number,"p_order_id": string,"p_reason"?: string,"p_restock"?: boolean }; Returns: undefined
                           },
"release_order_stock":
{ Args: { "p_actor"?: string,"p_order_id": string,"p_restock": boolean }; Returns: undefined
                           },
"save_variants":
{ Args: { "p_product_id": string,"p_variants": Json }; Returns: undefined
                           },
"set_fulfilment":
{ Args: { "p_courier"?: string,"p_order_id": string,"p_status": string,"p_tracking_number"?: string,"p_tracking_url"?: string }; Returns: boolean
                           },
"start_campaign":
{ Args: { "p_campaign_id": string }; Returns: number
                           },
"start_due_campaigns":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"subscribe":
{ Args: { "p_confirmed"?: boolean,"p_email": string,"p_first_name"?: string,"p_source"?: string }; Returns: string
                           },
"unsubscribe":
{ Args: { "p_token": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
