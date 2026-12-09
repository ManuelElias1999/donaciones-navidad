#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Address, Env, String};

#[contracttype]
enum Key {
    Owner,
    NextOwner,
    Organizer(Address),
    Count,
    Record(u32),
}

#[contracttype]
#[derive(Clone)]
pub struct Donation {
    pub id: u32,
    pub organizer: Address,
    pub city: u32,
    pub category: u32,
    pub units: u32,
    pub donor: String,
    pub detail: String,
    pub timestamp: u64,
}

#[contract]
pub struct Navidad;

#[cfg(not(feature = "items"))]
#[contractimpl]
impl Navidad {
    pub fn __constructor(env: Env, owner: Address) {
        env.storage().instance().set(&Key::Owner, &owner);
    }

    pub fn owner(env: Env) -> Address {
        env.storage().instance().get(&Key::Owner).unwrap()
    }

    pub fn propose_owner(env: Env, next: Address) {
        Self::owner(env.clone()).require_auth();
        env.storage().instance().set(&Key::NextOwner, &next);
    }

    pub fn accept_owner(env: Env) {
        let next: Address = env.storage().instance().get(&Key::NextOwner).unwrap();
        next.require_auth();
        env.storage().instance().set(&Key::Owner, &next);
        env.storage().instance().remove(&Key::NextOwner);
    }

    pub fn city_of(env: Env, organizer: Address) -> Option<u32> {
        env.storage().persistent().get(&Key::Organizer(organizer))
    }

    pub fn grant(env: Env, organizer: Address, city: u32) {
        Self::owner(env.clone()).require_auth();
        assert!(city < 3, "invalid city");
        env.storage().persistent().set(&Key::Organizer(organizer.clone()), &city);
        env.events().publish((symbol_short!("grant"), organizer), city);
    }

    pub fn revoke(env: Env, organizer: Address) {
        Self::owner(env.clone()).require_auth();
        env.storage().persistent().remove(&Key::Organizer(organizer.clone()));
        env.events().publish((symbol_short!("revoke"), organizer), ());
    }

}

#[cfg(feature = "items")]
#[contractimpl]
impl Navidad {
    pub fn __constructor(env: Env, registry: Address) {
        env.storage().instance().set(&Key::Owner, &registry);
    }

    pub fn registry(env: Env) -> Address {
        env.storage().instance().get(&Key::Owner).unwrap()
    }

    pub fn owner(env: Env) -> Address {
        env.invoke_contract(&Self::registry(env.clone()), &symbol_short!("owner"), soroban_sdk::vec![&env])
    }

    pub fn city_of(env: Env, organizer: Address) -> Option<u32> {
        use soroban_sdk::IntoVal;
        env.invoke_contract(&Self::registry(env.clone()), &symbol_short!("city_of"), soroban_sdk::vec![&env, organizer.into_val(&env)])
    }

}

#[contractimpl]
impl Navidad {
    pub fn count(env: Env) -> u32 {
        env.storage().instance().get(&Key::Count).unwrap_or(0)
    }

    pub fn get(env: Env, id: u32) -> Option<Donation> {
        env.storage().persistent().get(&Key::Record(id))
    }

    pub fn record(env: Env, organizer: Address, city: u32, category: u32,
                  units: u32, donor: String, detail: String) -> u32 {
        organizer.require_auth();
        assert!(city < 3 && units > 0, "invalid donation");
        #[cfg(feature = "items")]
        assert!((3..6).contains(&category), "invalid item category");
        #[cfg(not(feature = "items"))]
        assert!(category < 3, "invalid category");
        assert!(donor.len() <= 320 && detail.len() <= 640, "text too long");
        assert!(category == 0 || !detail.is_empty(), "missing detail");
        if organizer != Self::owner(env.clone()) {
            assert!(Self::city_of(env.clone(), organizer.clone()) == Some(city), "unauthorized city");
        }
        let id = Self::count(env.clone()).checked_add(1).unwrap();
        let donation = Donation { id, organizer, city, category, units, donor, detail,
            timestamp: env.ledger().timestamp() };
        env.storage().persistent().set(&Key::Record(id), &donation);
        env.storage().instance().set(&Key::Count, &id);
        env.events().publish((symbol_short!("donation"), city), donation);
        id
    }
}

#[cfg(all(test, not(feature = "items")))]
mod test;
