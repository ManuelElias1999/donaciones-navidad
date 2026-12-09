extern crate std;
use super::*;
use soroban_sdk::testutils::Address as _;

#[test]
fn permissions_and_history() {
    let env = Env::default();
    let owner=Address::generate(&env);
    let organizer=Address::generate(&env);
    let outsider=Address::generate(&env);
    let id=env.register(Navidad, (&owner,));
    let client=NavidadClient::new(&env,&id);
    assert_eq!(client.owner(),owner);
    assert!(client.try_grant(&organizer,&1).is_err());
    env.mock_all_auths();
    client.grant(&organizer,&1);
    let anonymous=String::from_str(&env,"");
    let detail=String::from_str(&env,"Rompecabezas");
    assert!(client.try_record(&outsider,&1,&1,&2,&anonymous,&detail).is_err());
    assert!(client.try_record(&organizer,&2,&1,&2,&anonymous,&detail).is_err());
    let n=client.record(&organizer,&1,&1,&2,&anonymous,&detail);
    let entry=client.get(&n).unwrap();
    assert_eq!(entry.organizer,organizer);
    assert_eq!(entry.detail,detail);
    assert_eq!(entry.donor,anonymous);
    client.revoke(&organizer);
    assert!(client.try_record(&organizer,&1,&1,&2,&anonymous,&detail).is_err());
    client.record(&owner,&0,&1,&1,&anonymous,&detail);
    assert_eq!(client.count(),2);
}
