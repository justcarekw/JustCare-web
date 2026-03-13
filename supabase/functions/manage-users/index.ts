import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) throw new Error("Unauthorized");

    const body = await req.json();
    const { action } = body;

    // Allow managed users to update their own last_seen
    if (action === "update_last_seen") {
      const userId = body.user_id || caller.id;
      // Only allow updating own record (unless admin)
      const { data: isAdminRole } = await adminClient
        .from("user_roles")
        .select("role")
        .eq("user_id", caller.id)
        .eq("role", "admin")
        .maybeSingle();
      const targetId = isAdminRole ? userId : caller.id;
      await adminClient.from("managed_users").update({ last_seen_at: new Date().toISOString() }).eq("user_id", targetId);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: roleCheck } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleCheck) throw new Error("Admin access required");

    if (action === "create_user") {
      const { username, password, permissions } = body;
      if (!username || !password) throw new Error("Username and password required");

      const email = `${username.toLowerCase().replace(/[^a-z0-9]/g, "")}@housecarekw.local`;

      // Create auth user
      const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (createErr) throw createErr;

      // Add managed_users record
      await adminClient.from("managed_users").insert({
        user_id: newUser.user!.id,
        username,
        created_by: caller.id,
      });

      // Add permissions
      if (permissions && permissions.length > 0) {
        const permRows = permissions.map((p: string) => ({
          user_id: newUser.user!.id,
          permission: p,
        }));
        await adminClient.from("user_permissions").insert(permRows);
      }

      return new Response(JSON.stringify({ success: true, user_id: newUser.user!.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "toggle_active") {
      const { user_id, is_active } = body;
      await adminClient.from("managed_users").update({ is_active, updated_at: new Date().toISOString() }).eq("user_id", user_id);
      
      // Ban/unban user in auth
      if (!is_active) {
        await adminClient.auth.admin.updateUserById(user_id, { ban_duration: "876000h" });
      } else {
        await adminClient.auth.admin.updateUserById(user_id, { ban_duration: "none" });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_permissions") {
      const { user_id, permissions } = body;
      // Delete existing, re-insert
      await adminClient.from("user_permissions").delete().eq("user_id", user_id);
      if (permissions && permissions.length > 0) {
        const permRows = permissions.map((p: string) => ({
          user_id,
          permission: p,
        }));
        await adminClient.from("user_permissions").insert(permRows);
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_user") {
      const { user_id, username, password } = body;
      if (!user_id) throw new Error("user_id required");

      // Update username in managed_users
      if (username && username.trim()) {
        const newEmail = `${username.toLowerCase().replace(/[^a-z0-9]/g, "")}@housecarekw.local`;
        await adminClient.from("managed_users").update({ username: username.trim(), updated_at: new Date().toISOString() }).eq("user_id", user_id);
        await adminClient.auth.admin.updateUserById(user_id, { email: newEmail });
      }

      // Update password
      if (password && password.trim()) {
        if (password.length < 6) throw new Error("Password must be at least 6 characters");
        await adminClient.auth.admin.updateUserById(user_id, { password });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_user") {
      const { user_id } = body;
      await adminClient.from("user_permissions").delete().eq("user_id", user_id);
      await adminClient.from("managed_users").delete().eq("user_id", user_id);
      await adminClient.auth.admin.deleteUser(user_id);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "verify_password") {
      const { password: pwd } = body;
      // Re-authenticate the caller
      const { error } = await adminClient.auth.signInWithPassword({
        email: caller.email!,
        password: pwd,
      });
      if (error) {
        return new Response(JSON.stringify({ valid: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ valid: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    if (action === "delete_bookings") {
      const { booking_ids } = body;
      if (!booking_ids || booking_ids.length === 0) throw new Error("No bookings specified");
      
      // Delete related booking_workers first
      await adminClient.from("booking_workers").delete().in("booking_id", booking_ids);
      // Delete bookings
      const { error } = await adminClient.from("bookings").delete().in("id", booking_ids);
      if (error) throw error;
      
      return new Response(JSON.stringify({ success: true, deleted: booking_ids.length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Unknown action");
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
