// Shapes of the rows the API returns. Dates are ISO strings, money is a number, booleans are real booleans.

export type ActivityLog = {
          action: string
          actor_id: string | null
          business_id: string | null
          created_at: string
          details: string
          id: string
};

export type Branch = {
          address: string | null
          business_id: string
          city: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
};

export type Member = {
          branch_id: string | null
          business_id: string
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          login_name: string
          role: string
          user_id: string
};

export type Business = {
          address: string | null
          category: string
          city: string | null
          country: string | null
          created_at: string
          currency: string
          description: string
          email: string | null
          id: string
          name: string
          owner_id: string
          phone: string | null
          plan_id: string | null
          qr_token: string
          registration_number: string | null
          requested_plan_id: string | null
          status: "pending" | "active" | "suspended" | "deactivated"
          subscription_expires_at: string | null
          subscription_started_at: string | null
          website: string | null
};

export type ContactMessage = {
          created_at: string
          email: string
          id: string
          is_read: boolean
          message: string
          name: string
          subject: string
};

export type Feedback = {
          business_id: string
          comment: string
          created_at: string
          customer_name: string | null
          id: string
          kind: string
          rating: number
          responded_at: string | null
          response: string | null
          unit_label: string
};

export type MenuCategory = {
          business_id: string
          created_at: string
          id: string
          name: string
          sort_order: number
};

export type MenuItem = {
          business_id: string
          category_id: string
          created_at: string
          description: string
          id: string
          image_url: string | null
          is_available: boolean
          name: string
          price: number
};

export type Notification = {
          body: string
          created_at: string
          id: string
          kind: string
          read_at: string | null
          title: string
          user_id: string
};

export type OrderItem = {
          business_id: string
          id: string
          menu_item_id: string | null
          name: string
          order_id: string
          quantity: number
          unit_price: number
};

export type Order = {
          branch_id: string | null
          business_id: string
          created_at: string
          customer_name: string | null
          id: string
          note: string | null
          payment_method: string | null
          payment_status: string
          reference: string
          status: string
          total: number
          tracking_token: string
          unit_id: string | null
          unit_label: string
          updated_at: string
};

export type Plan = {
          created_at: string
          currency: string
          description: string
          features: string[]
          id: string
          is_active: boolean
          max_branches: number
          name: string
          price_monthly: number
          sort_order: number
};

export type Reservation = {
          branch_id: string | null
          business_id: string
          created_at: string
          customer_name: string
          email: string | null
          ends_at: string | null
          id: string
          note: string | null
          party_size: number
          phone: string | null
          starts_at: string
          status: string
          unit_id: string | null
};

export type ServiceRequest = {
          assigned_to: string | null
          branch_id: string | null
          business_id: string
          created_at: string
          id: string
          note: string | null
          reference: string
          service_type: string
          status: string
          tracking_token: string
          unit_id: string | null
          unit_label: string
          updated_at: string
};

export type SubscriptionPayment = {
          amount: number
          business_id: string
          currency: string
          id: string
          method: string
          months: number
          paid_at: string
          period_end: string
          period_start: string
          plan_id: string | null
          plan_name: string
          recorded_by: string | null
          reference: string | null
};

export type SupportTicket = {
          business_id: string
          category: string
          created_at: string
          created_by: string
          id: string
          status: string
          subject: string
          updated_at: string
};

export type TicketMessage = {
          author_id: string
          author_name: string
          body: string
          business_id: string
          created_at: string
          id: string
          is_staff: boolean
          ticket_id: string
};

export type Unit = {
          branch_id: string
          business_id: string
          capacity: number
          category: string | null
          created_at: string
          id: string
          kind: string
          label: string
          price: number
          qr_active: boolean
          qr_scans: number
          qr_token: string
          status: string
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  username: string | null;
  phone: string | null;
  created_at: string;
};
